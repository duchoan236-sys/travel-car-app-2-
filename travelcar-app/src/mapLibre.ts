import { Marker, Popup, type Map, type StyleSpecification } from 'maplibre-gl';

export const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'osm-raster': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.de/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap contributors',
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: 'osm-raster',
      type: 'raster',
      source: 'osm-raster',
    },
  ],
};

export function createMapMarker(
  map: Map,
  lng: number,
  lat: number,
  title: string,
  color: string
) {
  const element = document.createElement('div');
  element.style.width = '18px';
  element.style.height = '18px';
  element.style.borderRadius = '50%';
  element.style.border = '3px solid #ffffff';
  element.style.background = color;
  element.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.35)';

  return new Marker({ element })
    .setLngLat([lng, lat])
    .setPopup(new Popup({ closeButton: false, closeOnClick: false, offset: 12 }).setText(title))
    .addTo(map);
}

export function fitMapBounds(map: Map, coordinates: [number, number][]) {
  if (!coordinates.length) return;
  let west = coordinates[0][0];
  let east = coordinates[0][0];
  let south = coordinates[0][1];
  let north = coordinates[0][1];
  coordinates.forEach(([lng, lat]) => {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  });
  map.fitBounds([[west, south], [east, north]], { padding: 36, maxZoom: 16 });
}
