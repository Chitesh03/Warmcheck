import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Hand, Lock } from 'lucide-react';

function MapSync({ centerLat, centerLng, touchInteractive, onPickCoords }) {
  const map = useMap();

  useEffect(() => {
    map.setView([centerLat, centerLng], Math.max(map.getZoom(), 14), { animate: true });
  }, [centerLat, centerLng, map]);

  useEffect(() => {
    const container = map.getContainer();
    if (touchInteractive) {
      map.dragging.enable();
      map.touchZoom.enable();
      container.style.touchAction = 'none';
    } else {
      map.dragging.disable();
      map.touchZoom.disable();
      container.style.touchAction = 'pan-y';
    }
  }, [touchInteractive, map]);

  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useMapEvents({
    click(event) {
      onPickCoords({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });

  return null;
}

export default function HelpLocationPickerMap({
  initialLat,
  initialLng,
  exactCoords,
  onSelectCoords,
}) {
  const markerRef = useRef(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [mapUnlocked, setMapUnlocked] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(pointer: coarse)');
      setIsTouchDevice(mq.matches);
      const onChange = (event) => setIsTouchDevice(event.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }
    return undefined;
  }, []);

  const pinIcon = useMemo(
    () =>
      L.divIcon({
        className: 'warmcheck-help-pin',
        html: `
          <div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(239,68,68,0.38);box-shadow:0 0 18px 6px rgba(239,68,68,0.75);"></span>
            <span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#ef4444;border:3px solid #ffffff;"></span>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      }),
    []
  );

  const markerLat = exactCoords?.lat ?? initialLat;
  const markerLng = exactCoords?.lng ?? initialLng;
  const touchInteractive = !isTouchDevice || mapUnlocked;

  const dragHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker) {
          const pos = marker.getLatLng();
          onSelectCoords({
            lat: Number(pos.lat.toFixed(6)),
            lng: Number(pos.lng.toFixed(6)),
          });
        }
      },
    }),
    [onSelectCoords]
  );

  return (
    <div className="space-y-2.5">
      {isTouchDevice && (
        <button
          type="button"
          onClick={() => setMapUnlocked((prev) => !prev)}
          aria-pressed={mapUnlocked}
          className={`wc-btn inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-base font-extrabold ${
            mapUnlocked
              ? 'border-amber-500 bg-amber-400 text-slate-950'
              : 'border-edge bg-surface text-ink hover:bg-surface-hover'
          }`}
        >
          {mapUnlocked ? (
            <>
              <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Lock map to scroll dialog</span>
            </>
          ) : (
            <>
              <Hand className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span>Move map to drag pin</span>
            </>
          )}
        </button>
      )}

      <div className="relative z-0 isolate overflow-hidden rounded-xl border-2 border-edge bg-canvas">
        <MapContainer
          center={[markerLat, markerLng]}
          zoom={14}
          scrollWheelZoom={false}
          dragging={!isTouchDevice}
          touchZoom={!isTouchDevice}
          className="h-[220px] w-full sm:h-[250px]"
        >
          <MapSync
            centerLat={markerLat}
            centerLng={markerLng}
            touchInteractive={touchInteractive}
            onPickCoords={onSelectCoords}
          />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            className="osm-base-tiles"
          />
          <Marker
            ref={markerRef}
            position={[markerLat, markerLng]}
            draggable
            eventHandlers={dragHandlers}
            icon={pinIcon}
          />
        </MapContainer>
      </div>
    </div>
  );
}
