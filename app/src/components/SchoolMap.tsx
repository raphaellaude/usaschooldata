import {useEffect, useRef} from 'react';
import type {RefObject} from 'react';
import type {ExpressionSpecification} from 'maplibre-gl';
import {useNavigate} from 'react-router-dom';
import {MapLibreMap, NavigationControl, Popup, addProtocol, setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {Protocol} from 'pmtiles';
import layers from 'protomaps-themes-base';
import 'maplibre-gl/dist/maplibre-gl.css';
import {BASEMAP_URL} from '../constants';
import {INK, RED} from '../design-system/charts';

setWorkerUrl(workerUrl);
addProtocol('pmtiles', new Protocol().tile);

const SCHOOL_COLOR = RED;

interface SchoolMapProps {
  ncesCode: string;
  bounds: [number, number, number, number];
  insetRef?: RefObject<HTMLElement>;
  columnRef?: RefObject<HTMLElement>;
}

export default function SchoolMap({ncesCode, bounds, insetRef, columnRef}: SchoolMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const dataDirectory = import.meta.env.VITE_DATA_DIRECTORY || '/path/to/data';

  useEffect(() => {
    if (!containerRef.current) return;

    const [longitude, latitude] = bounds;
    const isSchool = ncesCode.length === 12;
    const inDistrict: ExpressionSpecification = [
      '==',
      ['slice', ['get', 'ncessch'], 0, ncesCode.length],
      ncesCode,
    ];
    const map = new MapLibreMap({
      container: containerRef.current,
      bounds,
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
          districts: {
            type: 'vector',
            url: `pmtiles://${dataDirectory}/tiles/districts.pmtiles`,
            attribution:
              '<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html">Census TIGER/Line</a>',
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
            id: 'district-fill',
            type: 'fill',
            source: 'districts',
            'source-layer': 'districts',
            filter: ['==', ['get', 'leaid'], ncesCode],
            paint: {'fill-color': SCHOOL_COLOR, 'fill-opacity': 0.08},
          },
          {
            id: 'district-line',
            type: 'line',
            source: 'districts',
            'source-layer': 'districts',
            filter: ['==', ['get', 'leaid'], ncesCode.slice(0, 7)],
            paint: {'line-color': SCHOOL_COLOR, 'line-width': 2},
          },
          {
            id: 'schools',
            type: 'circle',
            source: 'schools',
            'source-layer': 'schools',
            filter: ['!', inDistrict],
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 14, 5],
              'circle-color': INK,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1,
            },
          },
          {
            id: 'district-schools',
            type: 'circle',
            source: 'schools',
            'source-layer': 'schools',
            filter: inDistrict,
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2.5, 14, 6],
              'circle-color': SCHOOL_COLOR,
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 1,
            },
          },
          {
            id: 'school',
            type: 'circle',
            source: 'school',
            filter: ['literal', isSchool],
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
      map.fitBounds(bounds, {
        padding: {left: left + 24, top: 24, right: right + 24, bottom: 24},
        maxZoom: 13,
        animate: false,
      });
    };
    centerBesideInset();
    const resizeObserver = new ResizeObserver(centerBesideInset);
    resizeObserver.observe(container);

    const popup = new Popup({closeButton: false, closeOnClick: false, offset: 8});

    map.on('mousemove', ['schools', 'district-schools'], e => {
      const feature = e.features?.[0];
      if (!feature) return;
      map.getCanvas().style.cursor = 'pointer';
      popup.setLngLat(e.lngLat).setText(String(feature.properties.sch_name)).addTo(map);
    });

    map.on('mouseleave', ['schools', 'district-schools'], () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', ['schools', 'district-schools'], e => {
      const feature = e.features?.[0];
      if (feature) navigate(`/profiles/${feature.properties.ncessch}`);
    });

    return () => {
      resizeObserver.disconnect();
      map.remove();
    };
  }, [ncesCode, bounds, insetRef, columnRef, dataDirectory, navigate]);

  return <div ref={containerRef} className="h-full w-full" />;
}
