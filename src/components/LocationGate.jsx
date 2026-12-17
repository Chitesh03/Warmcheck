import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Compass,
  Flame,
  Loader2,
  MapPin,
  Moon,
  Search,
  Sun,
  Type,
} from 'lucide-react';
import { searchCities, verifyUSLocation } from '../services/weather';

export default function LocationGate({
  currentLocation,
  onSelectLocation,
  onCancel,
  largerText,
  onToggleLargerText,
  theme,
  onToggleTheme,
}) {
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState('');

  const [query, setQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  const isLight = theme === 'light';

  function handleUseCurrentLocation() {
    setGeoError('');

    if (!navigator.geolocation) {
      setGeoError(
        'Location detection is not supported here. Please search for a US city below.'
      );
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const verified = await verifyUSLocation(
            position.coords.latitude,
            position.coords.longitude
          );
          await onSelectLocation(verified);
        } catch (error) {
          if (error?.code === 'OUTSIDE_US') {
            setGeoError(
              'WarmCheck only works in the United States. Search for a US city instead.'
            );
          } else {
            setGeoError(
              'We could not verify your current location right now. Please try again or search for a US city below.'
            );
          }
        } finally {
          setGeoLoading(false);
        }
      },
      (error) => {
        setGeoLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGeoError(
            'Location permission was denied. Please try again or search for a US city below.'
          );
        } else {
          setGeoError(
            'We could not get your current location. Please try again or search for a US city below.'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  async function handleSearchSubmit(event) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchError('Enter at least 2 letters of a US city name.');
      setResults([]);
      setHasSearched(false);
      return;
    }

    setSearchLoading(true);
    setSearchError('');
    setHasSearched(true);

    try {
      const matches = await searchCities(trimmed);
      setResults(matches);
    } catch {
      setSearchError(
        'City search could not reach Open-Meteo. Please check your connection and try again.'
      );
      setResults([]);
    } finally {
      setSearchLoading(false);
    }
  }

  async function handlePickCity(city) {
    await onSelectLocation({
      lat: city.lat,
      lng: city.lng,
      shortName: city.name,
      displayName: city.displayName,
      state: city.admin1,
      timezone: city.timezone || '',
      countryCode: 'US',
      source: 'search',
    });
  }

  return (
    <div className="min-h-screen bg-canvas porch-ambient text-ink flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="wc-card-enter wc-surface-card mx-auto w-full max-w-xl rounded-2xl border-2 border-edge bg-surface p-5 shadow-porch sm:p-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-accent-text ring-1 ring-amber-500/50 shadow-porch"
              aria-hidden="true"
            >
              <Flame className="h-6 w-6" />
            </span>
            <div>
              <span className="block font-display text-xl font-extrabold text-ink">
                WarmCheck
              </span>
              <span className="block text-sm font-bold text-ink-muted">
                Choose your US community location
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onToggleLargerText && (
              <button
                type="button"
                onClick={onToggleLargerText}
                aria-pressed={largerText}
                aria-label={`Larger text: ${largerText ? 'On' : 'Off'}`}
                className={`wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-extrabold ${
                  largerText
                    ? 'border-amber-500 bg-amber-400 text-slate-950'
                    : 'border-edge bg-surface-alt text-ink'
                }`}
              >
                <Type className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Larger text</span>
              </button>
            )}

            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-pressed={isLight}
                aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
                className="wc-btn inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface-alt px-3 py-2 text-sm font-extrabold text-ink"
              >
                {isLight ? (
                  <>
                    <Moon className="h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {currentLocation && onCancel && (
          <div className="mt-4">
            <button
              type="button"
              onClick={onCancel}
              className="wc-btn inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-edge bg-surface-alt px-4 py-2 text-base font-bold text-ink hover:bg-surface-hover"
            >
              <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Keep {currentLocation.shortName}</span>
            </button>
          </div>
        )}

        <div className="mt-6 space-y-2">
          <h1 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">
            Where are you checking in from?
          </h1>
          <p className="text-base text-ink-muted">
            WarmCheck serves communities across the United States with local winter weather, cold
            warnings, warming shelters, and check-ins.
          </p>
        </div>

        {/* Option 1: Use current location */}
        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={geoLoading}
            className="wc-btn inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-amber-400 px-5 py-3.5 text-lg font-extrabold text-slate-950 shadow-porch hover:bg-amber-300 disabled:opacity-70"
          >
            {geoLoading ? (
              <Loader2 className="h-6 w-6 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Compass className="h-6 w-6 shrink-0" aria-hidden="true" />
            )}
            <span>{geoLoading ? 'Checking US location...' : 'Use my current location'}</span>
          </button>

          {geoError && (
            <div
              role="alert"
              className={`flex items-start gap-2.5 rounded-xl border-2 p-3.5 text-base font-bold ${
                isLight
                  ? 'border-amber-700 bg-amber-50 text-amber-950'
                  : 'border-amber-400/60 bg-amber-950/50 text-amber-100'
              }`}
            >
              <AlertCircle
                className={`mt-0.5 h-5 w-5 shrink-0 ${isLight ? 'text-amber-700' : 'text-amber-300'}`}
                aria-hidden="true"
              />
              <span>{geoError}</span>
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-edge-subtle" />
          <span className="text-sm font-bold uppercase tracking-wider text-ink-muted">Or</span>
          <div className="h-px flex-1 bg-edge-subtle" />
        </div>

        {/* Option 2: Search for your city */}
        <section aria-labelledby="city-search-heading" className="space-y-4">
          <h2 id="city-search-heading" className="font-display text-xl font-bold text-ink">
            Search for your city
          </h2>

          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="city-search-input" className="sr-only">
              US city name
            </label>
            <input
              id="city-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type a US city (e.g. Chicago, New York)"
              className="min-h-[48px] w-full flex-1 rounded-xl border-2 border-edge bg-canvas px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={searchLoading}
              className="wc-btn inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-amber-500/80 bg-surface-alt px-5 py-3 text-base font-extrabold text-accent-text hover:bg-surface-hover disabled:opacity-70"
            >
              {searchLoading ? (
                <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <span>{searchLoading ? 'Searching' : 'Search'}</span>
            </button>
          </form>

          {searchError && (
            <p role="alert" className="text-base font-bold text-accent-text">
              {searchError}
            </p>
          )}

          {hasSearched && !searchLoading && !searchError && results.length === 0 && (
            <p className="rounded-xl border border-edge bg-surface-alt p-4 text-base text-ink">
              No US city found. Check the spelling.
            </p>
          )}

          {results.length > 0 && (
            <ul className="space-y-2.5" aria-label="US city search results">
              {results.map((city) => (
                <li key={city.id}>
                  <button
                    type="button"
                    onClick={() => handlePickCity(city)}
                    className="wc-btn flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-edge bg-surface-alt px-4 py-3 text-left hover:border-amber-500 hover:bg-surface-hover"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MapPin
                        className="h-5 w-5 shrink-0 text-amber-500"
                        aria-hidden="true"
                      />
                      <span className="truncate text-lg font-bold text-ink">
                        {city.displayName}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-extrabold text-slate-950">
                      Select
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
