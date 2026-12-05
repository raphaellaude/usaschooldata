import {useEffect, useRef} from 'react';
import type {RefObject} from 'react';
import {useNavigate} from 'react-router-dom';
import {MapLibreMap, NavigationControl, Popup, addProtocol, setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {Protocol} from 'pmtiles';
import layers from 'protomaps-themes-base';
import 'maplibre-gl/dist/maplibre-gl.css';
import {BASEMAP_URL} from '../constants';

setWorkerUrl(workerUrl);
addProtocol('pmtiles', new Protocol().tile);

const SCHOOL_COLOR = '#2563eb';

interface SchoolMapProps {
  ncessch: string;
  latitude: number;
  longitude: number;
  insetRef?: RefObject<HTMLElement>;
  columnRef?: RefObject<HTMLElement>;
}

export default function SchoolMap({
  ncessch,
  latitude,
  longitude,
  insetRef,
  columnRef,
}: SchoolMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const dataDirectory = import.meta.env.VITE_DATA_DIRECTORY || '/path/to/data';

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      center: [longitude, latitude],
      zoom: 13,
      scrollZoom: false,
      attributionControl: {compact: true},
      style: {
        version: 8,
        glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
        sources: {
          protomaps: {
            type: 'vector',
            url: `pmtiles://${BASEMAP_URL}`,
            attribution:
              '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
          },
          schools: {
            type: 'vector',
            url: `pmtiles://${dataDirectory}/tiles/schools.pmtiles`,
            attribution: '<a href="https://nces.ed.gov/programs/edge/">NCES EDGE</a>',
          },
          school: {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {type: 'Point', coordinates: [longitude, latitude]},
            },
          },
        },
        layers: [
          ...layers('protomaps', 'grayscale'),
          {
            id: 'schools',
            type: 'circle',
            source: 'schools',
            'source-layer': 'schools',
            filter: ['!=', ['get', 'ncessch'], ncessch],
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 14, 5],
              'circle-color': '#6b7280',
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1,
            },
          },
          {
            id: 'school',
            type: 'circle',
            source: 'school',
            paint: {
              'circle-radius': 8,
              'circle-color': SCHOOL_COLOR,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2,
            },
          },
        ],
      },
    });

    map.addControl(new NavigationControl({showCompass: false}), 'top-right');

    const container = containerRef.current;
    const centerBesideInset = () => {
      const mapRect = container.getBoundingClientRect();
      const insetRect = insetRef?.current?.getBoundingClientRect();
      const overlaps =
        insetRect && insetRect.top < mapRect.bottom && insetRect.bottom > mapRect.top;
      const left = overlaps ? Math.max(0, insetRect.right - mapRect.left) : 0;
      const column = columnRef?.current;
      const columnRight = column
        ? column.getBoundingClientRect().right - parseFloat(getComputedStyle(column).paddingRight)
        : mapRect.right;
      const right = overlaps ? Math.max(0, mapRect.right - columnRight) : 0;
      map.resize();
      map.jumpTo({center: [longitude, latitude], padding: {left, top: 0, right, bottom: 0}});
    };
    centerBesideInset();
    const resizeObserver = new ResizeObserver(centerBesideInset);
    resizeObserver.observe(container);

    const popup = new Popup({closeButton: false, closeOnClick: false, offset: 8});

    map.on('mousemove', 'schools', e => {
      const feature = e.features?.[0];
      if (!feature) return;
      map.getCanvas().style.cursor = 'pointer';
      popup.setLngLat(e.lngLat).setText(String(feature.properties.sch_name)).addTo(map);
    });

    map.on('mouseleave', 'schools', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', 'schools', e => {
      const feature = e.features?.[0];
      if (feature) navigate(`/profiles/${feature.properties.ncessch}`);
    });

    return () => {
      resizeObserver.disconnect();
      map.remove();
    };
  }, [ncessch, latitude, longitude, insetRef, columnRef, dataDirectory, navigate]);

  return <div ref={containerRef} className="h-full w-full" />;
}
