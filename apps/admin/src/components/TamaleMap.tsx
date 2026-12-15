'use client';
/* The Tamale base map (our own OSM tiles) for the console. Loads the shared style script once,
   then hands the map instance to the parent through onReady. */
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Protocol } from 'pmtiles';

export const TAMALE: [number, number] = [-0.8393, 9.4034];
let protocol = false;
let styleScript: Promise<void> | null = null;
function loadStyle() {
  if ((window as any).TamaleStyle) return Promise.resolve();
  if (!styleScript) styleScript = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = '/map/style.js'; s.onload = () => res(); s.onerror = rej; document.head.appendChild(s);
  });
  return styleScript;
}

export default function TamaleMap({ onReady, center = TAMALE, zoom = 13.2, quiet = true, className = 'map', interactive = true }: {
  onReady?: (map: maplibregl.Map) => void | (() => void); center?: [number, number]; zoom?: number; quiet?: boolean; className?: string; interactive?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: maplibregl.Map | null = null, gone = false, cleanup: void | (() => void);
    loadStyle().then(() => {
      if (gone || !el.current) return;
      if (!protocol) { maplibregl.addProtocol('pmtiles', new Protocol().tile); protocol = true; }
      const style = (window as any).TamaleStyle.build({ tiles: `pmtiles://${location.origin}/map/tamale.pmtiles` });
      style.glyphs = `${location.origin}/map/fonts/{fontstack}/{range}.pbf`;
      if (quiet) {
        style.layers = style.layers.filter((l: any) => !['poi-3', 'address', 'building-number', 'oneway', 'power', 'structure'].includes(l.id));
        for (const l of style.layers) if (l.id === 'poi-2') l.minzoom = 16;
      }
      map = new maplibregl.Map({
        container: el.current, style, center, zoom, minZoom: 10, maxZoom: 19, interactive,
        maxBounds: [[-1.25, 9.05], [-0.45, 9.8]], attributionControl: false, dragRotate: false, pitchWithRotate: false,
        pixelRatio: Math.min(devicePixelRatio || 1, 2), fadeDuration: 120,
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      if (interactive) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.on('load', () => { if (!gone && map) cleanup = onReady?.(map); });
    });
    return () => { gone = true; if (typeof cleanup === 'function') cleanup(); map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={el} className={className} />;
}

export function el(html: string) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as HTMLElement; }
