/* Tamale map style over tamale.pmtiles. One style serves 2D and 3D:
   3D only changes pitch and building extrusion height (Tamale is flat, so no terrain mesh). */
(function () {
  const C = {
    land: '#F5F2EC', halo: '#FFFFFF',
    water: '#A3CBF2', waterLine: '#86B8EC', waterLabel: '#3D73B8', wetland: '#D5E7E1',
    road: '#FFFFFF', roadCase: '#E2DCD1',
    major: '#FFDC8A', majorCase: '#EDB95A', secondary: '#FFF0C2', secondaryCase: '#E5CF95',
    unpaved: '#F2E9DA', unpavedCase: '#DDCDB2', track: '#BFA27A', path: '#A39A8A', rail: '#A7ACB5',
    building: '#E7E2D9', buildingLine: '#D8D0C2', buildingShadow: 'rgba(80,66,40,0.10)', building3d: '#F3EFE9',
    label: '#3B3F4A', label2: '#6F7280', areaLabel: '#8A8478',
  };

  const LANDUSE = [
    [['residential'], '#F0ECE5'],
    [['commercial', 'retail'], '#F6E9E3'],
    [['industrial', 'railway', 'quarry', 'landfill', 'works', 'wastewater_plant', 'water_works', 'substation', 'plant'], '#ECE8EF'],
    [['farmland', 'farmyard', 'orchard', 'plant_nursery', 'greenhouse_horticulture', 'allotments', 'vineyard'], '#ECF1DC'],
    [['grass', 'meadow', 'grassland', 'village_green', 'heath', 'recreation_ground', 'common', 'flowerbed'], '#E0ECD0'],
    [['forest', 'wood', 'scrub'], '#D0E4BE'],
    [['park', 'garden', 'nature_reserve', 'golf_course', 'camp_site', 'zoo'], '#D3E9C4'],
    [['pitch', 'stadium', 'track', 'sports_centre', 'playground', 'fitness_station', 'swimming_pool'], '#C9E6B6'],
    [['school', 'university', 'college', 'kindergarten', 'education'], '#F6EED4'],
    [['hospital', 'clinic'], '#F8E1E1'],
    [['cemetery', 'grave_yard'], '#DCE6D3'],
    [['place_of_worship', 'religious'], '#F1E8DB'],
    [['marketplace'], '#F8E4CC'],
    [['aerodrome'], '#EAEAEF'], [['apron', 'helipad'], '#DEDEE5'],
    [['military', 'prison', 'barracks', 'police', 'fire_station', 'courthouse', 'townhall'], '#EEE6E6'],
    [['parking', 'bus_station', 'fuel'], '#ECEAE6'],
    [['construction', 'brownfield', 'greenfield'], '#EEE9DF'],
    [['bare_rock', 'sand', 'scree', 'shingle', 'mud', 'beach'], '#F0E8D8'],
    [['wetland'], C.wetland],
  ];
  const landuseColor = ['match', ['get', 'kind'], ...LANDUSE.flatMap(([k, c]) => [k, c]), 'rgba(0,0,0,0)'];

  // POI categories: colours + kinds. Mirrors pipeline/places.mjs so search and map agree.
  const CATS = {
    food:      { label: 'Food',       color: '#EA6A2A', kinds: ['restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'food_court', 'ice_cream', 'biergarten', 'nightclub', 'bakery', 'butcher', 'beverages', 'greengrocer', 'convenience', 'confectionery', 'deli', 'water'] },
    market:    { label: 'Markets',    color: '#D69200', kinds: ['marketplace', 'supermarket', 'mall', 'department_store', 'wholesale'] },
    health:    { label: 'Health',     color: '#E0464B', kinds: ['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy', 'veterinary', 'nursing_home', 'chemist', 'laboratory', 'optometrist', 'centre', 'birthing_centre'] },
    worship:   { label: 'Worship',    color: '#7B5CD6', kinds: ['place_of_worship', 'monastery'] },
    education: { label: 'Schools',    color: '#B07F0C', kinds: ['school', 'university', 'college', 'kindergarten', 'library', 'training', 'driving_school', 'research_institute', 'educational_institution'] },
    money:     { label: 'Money',      color: '#1F9463', kinds: ['bank', 'atm', 'bureau_de_change', 'money_transfer', 'mobile_money_agent', 'payment_centre', 'mobile_money'] },
    transport: { label: 'Transport',  color: '#2F6BF0', kinds: ['bus_station', 'bus_stop', 'taxi', 'fuel', 'parking', 'car_rental', 'motorcycle_parking', 'aerodrome', 'terminal', 'gate', 'helipad', 'station', 'halt', 'stop_position', 'platform', 'car_repair', 'motorcycle_repair', 'tyres'] },
    stay:      { label: 'Hotels',     color: '#D9467A', kinds: ['hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'chalet'] },
    gov:       { label: 'Government', color: '#56657D', kinds: ['townhall', 'police', 'courthouse', 'post_office', 'fire_station', 'prison', 'embassy', 'customs', 'government', 'ambulance_station'] },
    leisure:   { label: 'Leisure',    color: '#3C9A50', kinds: ['park', 'garden', 'stadium', 'sports_centre', 'pitch', 'playground', 'swimming_pool', 'fitness_centre', 'golf_course', 'nature_reserve', 'attraction', 'museum', 'zoo', 'viewpoint', 'artwork', 'gallery', 'cinema', 'theatre', 'community_centre', 'events_venue', 'arts_centre', 'monument', 'memorial'] },
    shop:      { label: 'Shops',      color: '#C46A2B', kinds: [] },
    other:     { label: 'Other',      color: '#7A808C', kinds: [] },
  };
  const CAT_EXPR = ['match', ['get', 'kind'],
    ...Object.entries(CATS).filter(([, v]) => v.kinds.length).flatMap(([k, v]) => [v.kinds, k]),
    ['match', ['get', 'key'],
      'shop', 'shop', 'craft', 'shop', 'healthcare', 'health', 'historic', 'leisure', 'leisure', 'leisure',
      'tourism', 'leisure', 'other']];
  const CAT_COLOR = ['match', CAT_EXPR, ...Object.entries(CATS).flatMap(([k, v]) => [k, v.color]), CATS.other.color];
  // darker text colour per category, for legible labels on the light map
  const CAT_TEXT = ['match', CAT_EXPR, ...Object.entries(CATS).flatMap(([k, v]) => [k, shade(v.color, 0.72)]), '#555B66'];

  // icon id: a few kinds get their own glyph, otherwise the category glyph
  const ICON = ['case',
    ['==', ['get', 'kind'], 'fuel'], 'poi-fuel',
    ['==', ['get', 'kind'], 'aerodrome'], 'poi-plane',
    ['==', ['get', 'kind'], 'bus_stop'], 'poi-bus',
    ['all', ['==', ['get', 'kind'], 'place_of_worship'], ['==', ['get', 'religion'], 'muslim']], 'poi-mosque',
    ['all', ['==', ['get', 'kind'], 'place_of_worship'], ['==', ['get', 'religion'], 'christian']], 'poi-church',
    ['in', ['get', 'kind'], ['literal', ['pharmacy', 'chemist']]], 'poi-pharmacy',
    ['in', ['get', 'kind'], ['literal', ['cafe', 'bar', 'pub', 'nightclub', 'beverages']]], 'poi-drink',
    ['in', ['get', 'kind'], ['literal', ['atm']]], 'poi-atm',
    ['in', ['get', 'kind'], ['literal', ['police']]], 'poi-police',
    ['in', ['get', 'kind'], ['literal', ['pitch', 'stadium', 'sports_centre']]], 'poi-sport',
    ['concat', 'poi-', CAT_EXPR]];

  // importance: 0 shows from z13, 1 from z14, 2 from z15, 3 from z16
  const RANK = ['match', ['get', 'kind'],
    ['aerodrome', 'hospital', 'university', 'marketplace', 'stadium', 'bus_station'], 0,
    ['college', 'school', 'police', 'townhall', 'courthouse', 'mall', 'supermarket', 'place_of_worship', 'fuel', 'bank', 'clinic', 'hotel'], 1,
    ['restaurant', 'pharmacy', 'post_office', 'fast_food', 'cafe', 'guest_house', 'library', 'cinema', 'community_centre', 'atm', 'mobile_money_agent', 'pitch'], 2,
    3];

  // building heights (m): tag height > levels*3.2 > guess by type. Most Tamale homes are single storey.
  const HEIGHT = ['coalesce', ['get', 'height'], ['*', ['get', 'levels'], 3.2],
    ['match', ['get', 'kind'],
      ['apartments', 'commercial', 'office', 'hotel', 'hospital', 'retail', 'university', 'college', 'public', 'civic', 'government', 'dormitory', 'mosque', 'church', 'cathedral'], 7,
      ['industrial', 'warehouse', 'hangar', 'stadium', 'grandstand', 'transportation', 'train_station'], 8,
      ['school', 'kindergarten', 'clinic'], 4.2,
      ['hut', 'shed', 'roof', 'kiosk', 'toilets', 'garage', 'garages', 'container', 'carport', 'cabin', 'service'], 2.6,
      3.6]];
  const BASE = ['coalesce', ['get', 'min_height'], 0];

  const z = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
  const lin = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  // zoom curve whose value at each stop depends on a property: zk('kind', [[zoom, {a|b: v, _: default}], ...])
  const zk = (prop, stops) => ['interpolate', ['exponential', 1.5], ['zoom'],
    ...stops.flatMap(([zoom, m]) => [zoom, ['match', ['get', prop], ...Object.entries(m).filter(([k]) => k !== '_').flatMap(([k, v]) => [k.split('|'), v]), m._]])];
  // fade a layer in over half a zoom level instead of popping
  const fadeIn = (from) => lin(from, 0, from + 0.6, 1);

  const ROADS = [
    // id, kinds, minzoom, fill, casing, widths
    ['service', ['service', 'living_street', 'busway', 'road'], 13, C.road, C.roadCase, [13, 0.5, 16, 3, 19, 11]],
    ['minor', ['residential', 'unclassified', 'pedestrian'], 12, C.road, C.roadCase, [12, 0.6, 16, 5, 19, 16]],
    ['tertiary', ['tertiary'], 10, C.road, C.roadCase, [10, 0.7, 16, 7, 19, 20]],
    ['secondary', ['secondary'], 9, C.secondary, C.secondaryCase, [9, 0.8, 16, 8.5, 19, 24]],
    ['primary', ['primary'], 7, C.major, C.majorCase, [7, 1, 16, 10, 19, 28]],
    ['trunk', ['trunk', 'motorway'], 5, C.major, C.majorCase, [5, 1.2, 16, 11, 19, 30]],
  ];
  const isUnpaved = ['==', ['get', 'surface'], 'unpaved'];

  const FONT = { regular: ['Noto Sans Regular'], medium: ['Noto Sans Medium'], italic: ['Noto Sans Italic'] };

  function build(opts = {}) {
    const url = opts.tiles || 'pmtiles://tiles/tamale.pmtiles';
    const src = 'tamale';
    const L = [];
    const add = (layer) => L.push({ source: src, ...layer });

    L.push({ id: 'bg', type: 'background', paint: { 'background-color': C.land } });

    // ---- land
    add({ id: 'landuse', type: 'fill', 'source-layer': 'landuse', paint: { 'fill-color': landuseColor, 'fill-antialias': false } });
    add({ id: 'landuse-pitch-line', type: 'line', 'source-layer': 'landuse', minzoom: 15,
      filter: ['in', ['get', 'kind'], ['literal', ['pitch', 'track', 'stadium']]],
      paint: { 'line-color': '#AED69C', 'line-width': 1, 'line-opacity': fadeIn(15) } });

    // ---- water
    add({ id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': C.water } });
    const wwWidth = zk('kind', [[8, { 'river|canal': 1, stream: 0.2, _: 0.1 }], [12, { 'river|canal': 2.2, stream: 0.6, _: 0.3 }], [14, { 'river|canal': 3, stream: 1.6, _: 0.4 }], [18, { 'river|canal': 10, stream: 4, _: 2.2 }]]);
    const intermittent = ['==', ['get', 'intermittent'], true];
    add({ id: 'waterway', type: 'line', 'source-layer': 'waterway', filter: ['!', intermittent],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.waterLine, 'line-width': wwWidth } });
    add({ id: 'waterway-seasonal', type: 'line', 'source-layer': 'waterway', filter: intermittent,
      paint: { 'line-color': C.waterLine, 'line-width': wwWidth, 'line-dasharray': [3, 2] } });

    // ---- airport
    add({ id: 'aeroway', type: 'line', 'source-layer': 'aeroway',
      paint: { 'line-color': '#D2D2DA', 'line-width': zk('kind', [[9, { runway: 2, _: 0.5 }], [12, { runway: 10, _: 1 }], [14, { runway: 20, _: 6 }], [18, { runway: 120, _: 30 }]]) } });
    add({ id: 'road-area', type: 'fill', 'source-layer': 'road_area', paint: { 'fill-color': '#FCFBF8', 'fill-outline-color': C.roadCase } });

    // ---- buildings, 2D: soft offset shadow under a flat roof gives depth without 3D
    add({ id: 'building-shadow', type: 'fill', 'source-layer': 'building', minzoom: 15,
      paint: { 'fill-color': C.buildingShadow, 'fill-translate': lin(15, ['literal', [0.6, 0.6]], 19, ['literal', [3, 3]]), 'fill-opacity': fadeIn(15) } });
    add({ id: 'building', type: 'fill', 'source-layer': 'building', minzoom: 13,
      paint: { 'fill-color': C.building, 'fill-opacity': lin(13, 0, 13.6, 0.7, 15, 1) } });
    add({ id: 'building-line', type: 'line', 'source-layer': 'building', minzoom: 15.5,
      paint: { 'line-color': C.buildingLine, 'line-width': lin(15.5, 0.3, 19, 1), 'line-opacity': fadeIn(15.5) } });

    // ---- tracks & paths
    add({ id: 'track', type: 'line', 'source-layer': 'road', minzoom: 13, filter: ['==', ['get', 'kind'], 'track'],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': C.track, 'line-width': z(13, 0.6, 18, 2.4), 'line-dasharray': [3, 1.5], 'line-opacity': lin(13, 0, 13.6, 0.75) } });
    add({ id: 'path', type: 'line', 'source-layer': 'road', minzoom: 14,
      filter: ['in', ['get', 'kind'], ['literal', ['path', 'footway', 'cycleway', 'bridleway', 'steps', 'corridor']]],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': C.path, 'line-width': z(14, 0.5, 18, 1.8), 'line-dasharray': [1.5, 1.5], 'line-opacity': lin(14, 0, 14.6, 0.7) } });
    add({ id: 'construction', type: 'line', 'source-layer': 'road', minzoom: 13, filter: ['==', ['get', 'kind'], 'construction'],
      paint: { 'line-color': '#E8A93E', 'line-width': z(13, 1, 18, 6), 'line-dasharray': [2, 2], 'line-opacity': 0.7 } });

    // ---- roads: casings, then fills, so junctions merge
    const roadFilter = (kinds) => ['all', ['in', ['get', 'kind'], ['literal', kinds]], ['!=', ['get', 'tunnel'], true]];
    const scaled = (w, f) => z(...w.map((v, i) => (i % 2 ? v * f : v)));
    ROADS.forEach(([id, kinds, mz, , casing, w]) => add({ id: `${id}-case`, type: 'line', 'source-layer': 'road', minzoom: Math.max(mz, 12), filter: roadFilter(kinds),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['case', isUnpaved, C.unpavedCase, casing], 'line-width': scaled(w, 1.3), 'line-opacity': fadeIn(Math.max(mz, 12)) } }));
    ROADS.forEach(([id, kinds, mz, fill, , w]) => add({ id: `${id}-fill`, type: 'line', 'source-layer': 'road', minzoom: mz, filter: roadFilter(kinds),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['case', isUnpaved, C.unpaved, fill], 'line-width': z(...w), 'line-opacity': fadeIn(mz) } }));
    add({ id: 'bridge-case', type: 'line', 'source-layer': 'road', minzoom: 14, filter: ['==', ['get', 'bridge'], true],
      paint: { 'line-color': '#8D8676', 'line-width': z(14, 3, 19, 30), 'line-opacity': 0.3 } });
    add({ id: 'railway', type: 'line', 'source-layer': 'road', filter: ['==', ['get', 'kind'], 'railway'],
      paint: { 'line-color': C.rail, 'line-width': z(9, 0.8, 18, 3), 'line-dasharray': [4, 2] } });

    // ---- walls, fences, power lines
    add({ id: 'barrier', type: 'line', 'source-layer': 'barrier', minzoom: 15,
      paint: { 'line-color': ['match', ['get', 'kind'], 'hedge', '#A2C78F', 'fence', '#AAA295', '#968E80'],
        'line-width': z(15, 0.5, 19, 2.2), 'line-opacity': lin(15, 0, 15.6, 0.85) } });
    add({ id: 'structure', type: 'line', 'source-layer': 'structure', minzoom: 14, filter: ['!=', ['get', 'key'], 'power'],
      paint: { 'line-color': '#B5AE9F', 'line-width': z(14, 0.5, 19, 1.4), 'line-opacity': fadeIn(14) } });
    add({ id: 'power', type: 'line', 'source-layer': 'structure', minzoom: 14, filter: ['==', ['get', 'key'], 'power'],
      paint: { 'line-color': '#A2A2B0', 'line-width': z(14, 0.5, 19, 1.4), 'line-dasharray': [6, 3], 'line-opacity': fadeIn(14) } });

    // ---- buildings, 3D: height animates from 0 when the viewer switches to 3D
    add({ id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building', minzoom: 14,
      paint: {
        'fill-extrusion-color': ['match', ['get', 'kind'], ['mosque', 'church', 'cathedral'], '#ECE5F6', ['hospital', 'clinic'], '#F7E6E6',
          ['school', 'university', 'college'], '#F6F0DC', ['commercial', 'retail', 'office', 'hotel'], '#F4EAE4', C.building3d],
        'fill-extrusion-height': 0, 'fill-extrusion-base': 0,
        'fill-extrusion-height-transition': { duration: 900, delay: 0 },
        'fill-extrusion-opacity': 0, 'fill-extrusion-opacity-transition': { duration: 500, delay: 0 },
        'fill-extrusion-vertical-gradient': true,
      } });

    // ---- labels
    add({ id: 'waterway-label', type: 'symbol', 'source-layer': 'waterway', minzoom: 13, filter: ['has', 'name'],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT.italic, 'text-size': 11.5, 'symbol-spacing': 420, 'text-letter-spacing': 0.04 },
      paint: { 'text-color': C.waterLabel, 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.3 } });
    add({ id: 'oneway', type: 'symbol', 'source-layer': 'road', minzoom: 16, filter: ['in', ['get', 'oneway'], ['literal', [1, -1]]],
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 130, 'text-field': ['case', ['==', ['get', 'oneway'], -1], '‹', '›'],
        'text-font': FONT.medium, 'text-size': 16, 'text-keep-upright': false, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-color': '#B3AB9B', 'text-opacity': fadeIn(16) } });
    add({ id: 'road-label', type: 'symbol', 'source-layer': 'road', minzoom: 13,
      filter: ['all', ['has', 'name'], ['!=', ['get', 'kind'], 'railway']],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT.regular,
        'text-size': lin(13, 10, 16, 12, 19, 15), 'symbol-spacing': 380, 'text-max-angle': 28, 'text-padding': 3, 'text-letter-spacing': 0.02,
        'symbol-sort-key': ['match', ['get', 'kind'], ['trunk', 'primary'], 0, ['secondary'], 1, ['tertiary'], 2, 3] },
      paint: { 'text-color': '#565B66', 'text-halo-color': C.halo, 'text-halo-width': 1.5 } });
    add({ id: 'road-ref', type: 'symbol', 'source-layer': 'road', minzoom: 9, maxzoom: 15,
      filter: ['all', ['has', 'ref'], ['in', ['get', 'kind'], ['literal', ['trunk', 'primary', 'secondary']]]],
      layout: { 'symbol-placement': 'line', 'text-field': ['get', 'ref'], 'text-font': FONT.medium, 'text-size': 10, 'symbol-spacing': 520, 'text-rotation-alignment': 'viewport', 'text-letter-spacing': 0.05 },
      paint: { 'text-color': '#7A5A12', 'text-halo-color': C.major, 'text-halo-width': 3.5 } });

    add({ id: 'address', type: 'symbol', 'source-layer': 'address', minzoom: 17,
      layout: { 'text-field': ['get', 'housenumber'], 'text-font': FONT.regular, 'text-size': 10 },
      paint: { 'text-color': '#968F82', 'text-halo-color': C.halo, 'text-halo-width': 1 } });
    add({ id: 'building-number', type: 'symbol', 'source-layer': 'building', minzoom: 17, filter: ['has', 'housenumber'],
      layout: { 'text-field': ['get', 'housenumber'], 'text-font': FONT.regular, 'text-size': 10 },
      paint: { 'text-color': '#968F82', 'text-halo-color': C.halo, 'text-halo-width': 1 } });
    add({ id: 'landuse-label', type: 'symbol', 'source-layer': 'landuse', minzoom: 15, filter: ['has', 'name'],
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT.italic, 'text-size': 11, 'text-max-width': 8 },
      paint: { 'text-color': '#73796A', 'text-halo-color': C.halo, 'text-halo-width': 1.2, 'text-opacity': fadeIn(15) } });

    // POIs: icon pin + label. Fixed anchors so labels never jump while panning.
    const important = ['fuel', 'atm', 'bank', 'pharmacy', 'place_of_worship', 'hospital', 'clinic', 'bus_stop', 'school', 'marketplace', 'police'];
    const poiBase = ['any', ['has', 'name'], ['in', ['get', 'kind'], ['literal', important]]];
    [[0, 13], [1, 14], [2, 15], [3, 16]].forEach(([r, mz]) => add({
      id: `poi-${r}`, type: 'symbol', 'source-layer': 'poi', minzoom: mz,
      filter: ['all', poiBase, ['==', RANK, r]],
      layout: {
        'icon-image': ICON, 'icon-size': lin(mz, 0.7, mz + 2, 0.9, 19, 1),
        'icon-padding': 2, 'icon-allow-overlap': false,
        'text-field': ['coalesce', ['get', 'name'], ['get', 'name_en'], ''],
        'text-font': r === 0 ? FONT.medium : FONT.regular,
        'text-size': lin(mz, r === 0 ? 12 : 11, 19, r === 0 ? 15 : 13.5),
        'text-anchor': 'top', 'text-offset': [0, 1.05], 'text-max-width': 8.5, 'text-optional': true, 'text-padding': 4,
        'symbol-sort-key': ['-', 10, ['length', ['coalesce', ['get', 'name'], '']]],
      },
      paint: { 'text-color': CAT_TEXT, 'text-halo-color': C.halo, 'text-halo-width': 1.6, 'icon-opacity': fadeIn(mz), 'text-opacity': fadeIn(mz) },
    }));

    // places: neighbourhoods quiet and spaced, towns bold
    add({ id: 'place-minor', type: 'symbol', 'source-layer': 'place', minzoom: 12,
      filter: ['in', ['get', 'kind'], ['literal', ['quarter', 'neighbourhood', 'hamlet', 'locality', 'isolated_dwelling', 'farm', 'square']]],
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT.medium, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14,
        'text-size': lin(12, 9.5, 16, 11.5), 'text-max-width': 7, 'text-padding': 8 },
      paint: { 'text-color': C.areaLabel, 'text-halo-color': 'rgba(255,255,255,0.8)', 'text-halo-width': 1.4, 'text-opacity': fadeIn(12) } });
    add({ id: 'place-mid', type: 'symbol', 'source-layer': 'place', minzoom: 10,
      filter: ['in', ['get', 'kind'], ['literal', ['village', 'suburb']]],
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT.medium, 'text-size': lin(10, 11, 15, 15.5), 'text-max-width': 8, 'text-padding': 8 },
      paint: { 'text-color': '#454956', 'text-halo-color': C.halo, 'text-halo-width': 1.8, 'text-opacity': fadeIn(10) } });
    add({ id: 'place-major', type: 'symbol', 'source-layer': 'place',
      filter: ['in', ['get', 'kind'], ['literal', ['city', 'town']]],
      layout: { 'text-field': ['get', 'name'], 'text-font': FONT.medium, 'text-letter-spacing': 0.02,
        'text-size': lin(6, ['match', ['get', 'kind'], 'city', 15, 12], 13, ['match', ['get', 'kind'], 'city', 26, 16]) },
      paint: { 'text-color': '#22252D', 'text-halo-color': C.halo, 'text-halo-width': 2.2 } });

    return {
      version: 8,
      name: 'Tamale',
      glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
      sources: {
        [src]: { type: 'vector', url, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' },
      },
      sky: { 'sky-color': '#9CC7F0', 'horizon-color': '#F4EFE6', 'fog-color': '#F4EFE6', 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.75, 'fog-ground-blend': 0.9 },
      light: { anchor: 'viewport', color: '#ffffff', intensity: 0.32, position: [1.3, 210, 40] },
      layers: L,
    };
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // Icon glyphs on a 24x24 grid, drawn white on a coloured pin by the viewer.
  // s = stroke paths, f = filled paths.
  const GLYPHS = {
    food:      { s: ['M7 3v7', 'M4.5 3v4a2.5 2.5 0 0 0 5 0V3', 'M7 10v11', 'M17 21V3c-2 1-3.5 3.5-3.5 7 0 2 1.5 3 3.5 3'] },
    drink:     { s: ['M6 4h12l-1.5 8a4.5 4.5 0 0 1-9 0z', 'M12 16.5V20', 'M8.5 20.5h7'] },
    market:    { s: ['M3.5 9h17l-1.8 10.5a1.5 1.5 0 0 1-1.5 1.2H6.8a1.5 1.5 0 0 1-1.5-1.2z', 'M8 9l3.5-5.5', 'M16 9l-3.5-5.5', 'M9 13v4', 'M15 13v4'] },
    health:    { s: ['M12 5v14', 'M5 12h14'], w: 3.4 },
    pharmacy:  { s: ['M10.5 4.5l9 9a3.2 3.2 0 0 1-4.5 4.5l-9-9a3.2 3.2 0 0 1 4.5-4.5z', 'M8.2 11.2l4.5-4.5'] },
    worship:   { s: ['M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z'] },
    mosque:    { f: ['M15.5 3.5a8.5 8.5 0 1 0 5 15.4A7 7 0 1 1 15.5 3.5z'] },
    church:    { s: ['M12 3v18', 'M6.5 8.5h11'], w: 2.8 },
    education: { s: ['M2 9.5 12 4.5l10 5-10 5z', 'M6 11.5v5c3.5 2.5 8.5 2.5 12 0v-5', 'M22 9.5v5.5'] },
    money:     { s: ['M3 7h18v10H3z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'M6 10v4', 'M18 10v4'] },
    atm:       { s: ['M4 5h16v9H4z', 'M8 14v5h8v-5', 'M10 17h4', 'M8 9.5h8'] },
    transport: { s: ['M6.5 4h11A2.5 2.5 0 0 1 20 6.5V17H4V6.5A2.5 2.5 0 0 1 6.5 4z', 'M4 11h16', 'M7.5 20v-3', 'M16.5 20v-3', 'M7.5 14h.01', 'M16.5 14h.01'] },
    bus:       { s: ['M6.5 4h11A2.5 2.5 0 0 1 20 6.5V17H4V6.5A2.5 2.5 0 0 1 6.5 4z', 'M4 11h16', 'M7.5 20v-3', 'M16.5 20v-3'] },
    fuel:      { s: ['M5 20.5V5.5a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 1 1.5 1.5v15', 'M3.5 20.5h12', 'M5 10.5h9', 'M14 9.5l2.8 2v5.3a1.6 1.6 0 0 0 3.2 0V8.2L17 5'] },
    plane:     { f: ['M21 15.5v-2l-7.5-4.6V4a1.5 1.5 0 0 0-3 0v4.9L3 13.5v2l7.5-2.3V18l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5v-4.8z'] },
    stay:      { s: ['M3 19V6.5', 'M3 14.5h18V19', 'M21 14.5v-2.5a3 3 0 0 0-3-3h-7.5v5.5', 'M7 9.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z'] },
    gov:       { s: ['M3 20.5h18', 'M5 20.5v-9', 'M9.7 20.5v-9', 'M14.3 20.5v-9', 'M19 20.5v-9', 'M2.5 9.5 12 4l9.5 5.5z'] },
    police:    { s: ['M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z'] },
    leisure:   { f: ['M12 2.5 6 13h3.5l-3.5 5.5h5V22h2v-3.5h5L14.5 13H18z'] },
    sport:     { s: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 8l3.8 2.8-1.5 4.4H9.7l-1.5-4.4z', 'M12 3.5V8', 'M15.8 10.8l4.6-1.5', 'M14.3 15.2l2.8 3.8', 'M9.7 15.2l-2.8 3.8', 'M8.2 10.8 3.6 9.3'] },
    shop:      { s: ['M5.5 8h13l-1 12.5h-11z', 'M9 10.5V7a3 3 0 0 1 6 0v3.5'] },
    other:     { f: ['M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z'] },
  };
  // pin id -> [glyph, colour]
  const PINS = {
    'poi-food': ['food', CATS.food.color], 'poi-drink': ['drink', CATS.food.color],
    'poi-market': ['market', CATS.market.color], 'poi-health': ['health', CATS.health.color], 'poi-pharmacy': ['pharmacy', CATS.health.color],
    'poi-worship': ['worship', CATS.worship.color], 'poi-mosque': ['mosque', CATS.worship.color], 'poi-church': ['church', CATS.worship.color],
    'poi-education': ['education', CATS.education.color], 'poi-money': ['money', CATS.money.color], 'poi-atm': ['atm', CATS.money.color],
    'poi-transport': ['transport', CATS.transport.color], 'poi-bus': ['bus', CATS.transport.color], 'poi-fuel': ['fuel', CATS.transport.color],
    'poi-plane': ['plane', CATS.transport.color], 'poi-stay': ['stay', CATS.stay.color], 'poi-gov': ['gov', CATS.gov.color],
    'poi-police': ['police', CATS.gov.color], 'poi-leisure': ['leisure', CATS.leisure.color], 'poi-sport': ['sport', CATS.leisure.color],
    'poi-shop': ['shop', CATS.shop.color], 'poi-other': ['other', CATS.other.color],
  };

  // which style layers each "Show on map" toggle controls
  const GROUPS = {
    poi: ['poi-0', 'poi-1', 'poi-2', 'poi-3', 'landuse-label'],
    building: ['building', 'building-line', 'building-shadow', 'building-3d', 'building-number'],
    barrier: ['barrier'],
    address: ['address', 'building-number'],
    structure: ['structure', 'power'],
  };

  window.TamaleStyle = { build, CATS, CAT_EXPR, GROUPS, GLYPHS, PINS, HEIGHT, BASE, colors: C };
})();
