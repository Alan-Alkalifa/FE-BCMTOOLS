<script setup lang="ts">
import type { Map as LeafletMap, Marker, LeafletMouseEvent } from 'leaflet'
import type { RaMapAlert, RaMapArea, RaMapCircle, RaMapFocus, RaMapHotspot, RaMapMarker, RaMapNews, RaContactPin, RaMapStation, RaPin } from '~/composables/useRa'
import 'leaflet/dist/leaflet.css'

/**
 * A Leaflet map of RA locations. Read-only markers (the register, an assessment), or, with
 * `editable`, one pin the user places by clicking the map or dragging it (v-model:pin).
 * Leaflet is loaded on first use, so pages without a map don't download it.
 *
 * The map is a supplement: every place on it is also listed in text next to it.
 */
const props = withDefaults(defineProps<{
  markers?: RaMapMarker[]
  /** Rings: a distance around the selected place, or a disaster's affected area. */
  circles?: RaMapCircle[]
  /** A dashed line between two places, e.g. the distance being measured. */
  line?: [RaPin, RaPin] | null
  /** Areas drawn as polygons, e.g. BMKG's weather warnings. Not part of the fitted view. */
  areas?: RaMapArea[]
  /** An area the view fits, e.g. a building's zip code: its outline drawn lightly, or (without
   *  one) the view of its points. It moves the view each time it changes. */
  focus?: RaMapFocus | null
  editable?: boolean
  /** Accessible name of the map region. */
  label: string
  selected?: number | null
  heightClass?: string
  /** Refit the view whenever the markers or rings change (off where the user is placing a pin). */
  autoFit?: boolean
  /** Move the view to the pin when it jumps far (typed coordinates, a reset). */
  recentre?: boolean
  /** The editable pin's look: a building pin, or a disaster point. */
  pinVariant?: 'location' | 'crisis'
  /** The event point's name, e.g. "Incident point" (default "Disaster point"). */
  pinLabel?: string
  /** Zoom with the mouse wheel or trackpad (off by default, so scrolling the page never gets
   *  caught by a map). The + and - buttons and double-click always zoom. */
  scrollZoom?: boolean
  /** WAQI's air quality stations, each a dot with its AQI and its area. Not part of the fitted
   *  view. */
  stations?: RaMapStation[]
  /** The building's emergency contacts that are linked to a nearby place. */
  places?: RaContactPin[]
  /** Places GDELT's news mentions, each a square with its number of articles (violet for a
   *  disaster, amber for an incident); the selected one with its radius. Not part of the fitted
   *  view. */
  news?: RaMapNews[]
  /** NASA FIRMS's fire hotspots, small dots drawn on a canvas (there can be thousands); red
   *  when a building is within the radius. Not part of the fitted view. */
  hotspots?: RaMapHotspot[]
  /** GDACS's disaster alerts, each its event type in its alert level's colour; the selected one
   *  with its radius. Not part of the fitted view. */
  alerts?: RaMapAlert[]
}>(), {
  markers: () => [],
  circles: () => [],
  line: null,
  areas: () => [],
  focus: null,
  editable: false,
  selected: null,
  heightClass: 'h-96',
  autoFit: true,
  recentre: true,
  pinVariant: 'location',
  pinLabel: 'Disaster point',
  scrollZoom: false,
  stations: () => [],
  places: () => [],
  news: () => [],
  hotspots: () => [],
  alerts: () => [],
})
const pin = defineModel<RaPin | null>('pin', { default: null })
const emit = defineEmits<{ select: [id: number, variant: RaMapMarker['variant']], area: [id: string], station: [id: number], news: [id: string], hotspot: [id: number], alert: [id: number], ready: [] }>()

const { data: settings, error: settingsError } = useRaMapSettings()
const container = useTemplateRef<HTMLDivElement>('container')
const tilesFailed = ref(false)
const loadFailed = ref(false)

/** Indonesia, for a map with nothing on it yet. */
const DEFAULT_VIEW = { center: [-2.5, 118] as [number, number], zoom: 5 }
const PIN_ZOOM = 17

let L: typeof import('leaflet') | undefined
let map: LeafletMap | undefined
let layer: import('leaflet').LayerGroup | undefined
/** Hotspots are many: one canvas draws them all. */
let canvas: import('leaflet').Canvas | undefined
let editMarker: Marker | undefined

function icon(level: RaMapMarker['level'], active: boolean, approval?: RaPinApproval | null, out = false) {
  const colour = RA_PIN_CLASS[level ?? 'none']
  return L!.divIcon({
    html: raPinHtml(RA_PIN_SVG, approval, out),
    className: `ra-pin ${colour}${active ? ' ra-pin-active' : ''}${approval ? ` ra-pin-${approval}` : ''}`,
    iconSize: [32, 32],
    iconAnchor: [16, 31],
    tooltipAnchor: [0, -28],
  })
}

/** A disaster point: red, or orange while the disaster waits for approval. */
function crisisIcon(pending = false) {
  return L!.divIcon({
    html: RA_CRISIS_SVG,
    className: `ra-pin ra-pin-crisis ${pending ? 'text-warning' : 'text-error'}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    tooltipAnchor: [0, -14],
  })
}

/** A BMKG earthquake's epicentre: orange, red from magnitude 6.0. */
function quakeIcon(strong = false) {
  return L!.divIcon({
    html: RA_QUAKE_SVG,
    className: `ra-pin ra-pin-quake ${strong ? 'text-error' : 'text-warning'}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    tooltipAnchor: [0, -14],
  })
}

function branchIcon(level: RaMapMarker['level'], active: boolean, approval?: RaPinApproval | null, out = false) {
  const colour = RA_PIN_CLASS[level ?? 'none']
  return L!.divIcon({
    html: raPinHtml(RA_BRANCH_SVG, approval, out),
    className: `ra-pin ${colour}${active ? ' ra-pin-active' : ''}${approval ? ` ra-pin-${approval}` : ''}`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    tooltipAnchor: [0, -12],
  })
}

/** A WAQI station: its AQI in a dot of its band's colour (grey without a reading). */
function stationIcon(station: RaMapStation) {
  const colour = WAQI_BANDS.find((band) => band.code === station.band)
  const element = document.createElement('span')
  element.className = 'ra-aqi'
  element.textContent = station.aqi === null ? '–' : String(station.aqi)
  element.style.backgroundColor = colour?.hex ?? '#94a3b8'
  element.style.color = colour?.text ?? '#ffffff'
  return L!.divIcon({
    html: element,
    className: `ra-pin ra-pin-air${station.active ? ' ra-pin-active' : ''}`,
    iconSize: [30, 20],
    iconAnchor: [15, 10],
    tooltipAnchor: [0, -10],
  })
}

/** A GDELT news place: its number of articles in a violet square. */
function newsIcon(place: RaMapNews) {
  const element = document.createElement('span')
  element.className = place.incident ? 'ra-news ra-news-incident' : 'ra-news'
  element.textContent = place.count > 99 ? '99+' : String(place.count)
  return L!.divIcon({
    html: element,
    className: `ra-pin ra-pin-news${place.active ? ' ra-pin-active' : ''}`,
    iconSize: [26, 20],
    iconAnchor: [13, 10],
    tooltipAnchor: [0, -10],
  })
}

/** GDACS's alert levels, as GDACS colours them. */
const ALERT_COLOURS: Record<string, string> = { Green: '#15803d', Orange: '#c2410c', Red: '#b91c1c' }

/** A GDACS alert: its event type (EQ, FL, TC, ...) in a tag of its level's colour. */
function alertIcon(alert: RaMapAlert) {
  const element = document.createElement('span')
  element.className = 'ra-alert'
  element.textContent = alert.type
  element.style.backgroundColor = ALERT_COLOURS[alert.level] ?? ALERT_COLOURS.Green!
  return L!.divIcon({
    html: element,
    className: `ra-pin ra-pin-alert${alert.active ? ' ra-pin-active' : ''}`,
    iconSize: [26, 20],
    iconAnchor: [13, 10],
    tooltipAnchor: [0, -10],
  })
}

/** The emergency places' icons: a coloured disc with a white glyph (police, hospital, fire). */
const PLACE_STYLE: Record<RaContactPin['kind'], { colour: string, glyph: string, label: string }> = {
  police: { colour: '#1d4ed8', label: 'Police', glyph: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z"/>' },
  hospital: { colour: '#dc2626', label: 'Hospital', glyph: '<path d="M12 7v10M7 12h10"/>' },
  fire_station: { colour: '#ea580c', label: 'Fire station', glyph: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1.5 2 2 2 0-3-1-5 1-8Z"/>' },
}

function placeIcon(place: RaContactPin) {
  const style = PLACE_STYLE[place.kind]
  return L!.divIcon({
    html: `<span class="ra-place" style="background-color:${style.colour}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${style.glyph}</svg></span>`,
    className: 'ra-pin ra-pin-place',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    tooltipAnchor: [0, -13],
  })
}

/** A place's popup: its name, phone and distance, built as DOM so names are never HTML. */
function placePopup(place: RaContactPin) {
  const element = document.createElement('div')
  element.className = 'text-sm'
  const name = document.createElement('strong')
  name.textContent = place.label
  element.append(name)
  const lines = [
    PLACE_STYLE[place.kind].label,
    place.phone ? `Phone: ${place.phone}` : 'No phone number',
    place.distanceKm === null ? '' : `${place.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km from the pin`,
  ].filter(Boolean)
  for (const line of lines) {
    const row = document.createElement('div')
    row.textContent = line
    element.append(row)
  }
  return element
}

/** Tooltips take a DOM node, so names are never parsed as HTML. */
function tooltip(text: string) {
  const element = document.createElement('span')
  element.textContent = text
  return element
}

function drawMarkers(fit: boolean) {
  if (!L || !map || !layer) return
  layer.clearLayers()
  // Under everything else, and clicks pass through it to place a pin.
  for (const ring of props.focus?.polygons ?? []) {
    layer.addLayer(L.polygon(ring, { className: 'ra-focus', interactive: false }))
  }
  for (const area of props.areas) {
    for (const ring of area.polygons) {
      const shape = L.polygon(ring, { className: `ra-area${area.active ? ' ra-area-active' : ''}` })
      shape.bindTooltip(tooltip(area.label), { sticky: true })
      shape.on('click', () => emit('area', area.id))
      layer.addLayer(shape)
    }
  }
  for (const station of props.stations) {
    const colour = WAQI_BANDS.find((band) => band.code === station.band)
    layer.addLayer(L.circle([station.lat, station.lng], {
      radius: station.radiusM,
      className: `ra-radius-air${station.active ? ' ra-radius-air-active' : ''}`,
      color: colour?.hex ?? '#94a3b8',
      fillColor: colour?.hex ?? '#94a3b8',
      interactive: false,
    }))
    const marker = L.marker([station.lat, station.lng], {
      icon: stationIcon(station),
      title: station.label,
      alt: station.label,
      keyboard: true,
      riseOnHover: true,
      // Below the buildings and branches, which stay easy to pick.
      zIndexOffset: -1000,
    })
    marker.bindTooltip(tooltip(station.label), { direction: 'top' })
    marker.on('click', () => emit('station', station.id))
    layer.addLayer(marker)
  }
  for (const place of props.places) {
    const marker = L.marker([place.lat, place.lng], {
      icon: placeIcon(place),
      title: place.label,
      alt: place.label,
      keyboard: true,
      riseOnHover: true,
      zIndexOffset: -500,
    })
    marker.bindPopup(placePopup(place))
    layer.addLayer(marker)
  }
  for (const spot of props.hotspots) {
    const marker = L.circleMarker([spot.lat, spot.lng], {
      renderer: canvas,
      radius: spot.active ? 7 : spot.near ? 5 : 3.5,
      color: '#ffffff',
      weight: spot.active ? 2 : 1,
      fillColor: spot.near ? '#dc2626' : '#f97316',
      fillOpacity: 0.9,
    })
    marker.bindTooltip(tooltip(spot.label), { direction: 'top' })
    marker.on('click', () => emit('hotspot', spot.id))
    layer.addLayer(marker)
  }
  for (const alert of props.alerts) {
    if (alert.active) {
      const colour = ALERT_COLOURS[alert.level] ?? ALERT_COLOURS.Green!
      layer.addLayer(L.circle([alert.lat, alert.lng], { radius: alert.radiusM, className: 'ra-radius-alert', color: colour, fillColor: colour, interactive: false }))
    }
    const marker = L.marker([alert.lat, alert.lng], {
      icon: alertIcon(alert),
      title: alert.label,
      alt: alert.label,
      keyboard: true,
      riseOnHover: true,
      zIndexOffset: -800,
    })
    marker.bindTooltip(tooltip(alert.label), { direction: 'top' })
    marker.on('click', () => emit('alert', alert.id))
    layer.addLayer(marker)
  }
  for (const place of props.news) {
    if (place.active) {
      layer.addLayer(L.circle([place.lat, place.lng], { radius: place.radiusM, className: place.incident ? 'ra-radius-news ra-radius-news-incident' : 'ra-radius-news', interactive: false }))
    }
    const marker = L.marker([place.lat, place.lng], {
      icon: newsIcon(place),
      title: place.label,
      alt: place.label,
      keyboard: true,
      riseOnHover: true,
      zIndexOffset: -900,
    })
    marker.bindTooltip(tooltip(place.label), { direction: 'top' })
    marker.on('click', () => emit('news', place.id))
    layer.addLayer(marker)
  }
  for (const ring of props.circles) {
    layer.addLayer(L.circle([ring.lat, ring.lng], {
      radius: ring.radiusM,
      className: ring.quake
        ? 'ra-radius ra-radius-quake'
        : ring.crisis
          ? `ra-radius ${ring.pending ? 'ra-radius-pending' : 'ra-radius-crisis'}`
          : ring.active ? 'ra-radius ra-radius-active' : 'ra-radius',
      interactive: false,
    }))
  }
  if (props.line) {
    layer.addLayer(L.polyline(props.line.map((point) => [point.lat, point.lng] as [number, number]), {
      className: 'ra-measure',
      interactive: false,
    }))
  }
  for (const item of props.markers) {
    const active = item.variant !== 'crisis' && item.variant !== 'quake' && item.id === props.selected
    const marker = L.marker([item.lat, item.lng], {
      icon: item.variant === 'crisis'
        ? crisisIcon(item.pending)
        : item.variant === 'quake'
          ? quakeIcon(item.strong)
          : item.variant === 'branch'
            ? branchIcon(item.level, active, item.approval, item.outOfService)
            : icon(item.level, active, item.approval, item.outOfService),
      title: item.label,
      alt: item.label,
      keyboard: true,
      riseOnHover: true,
    })
    marker.bindTooltip(tooltip(item.label), { direction: 'top' })
    // Leaflet turns Enter on a focused marker into a click.
    marker.on('click', () => emit('select', item.id, item.variant))
    layer.addLayer(marker)
  }
  if (!fit) return
  const bounds = L.latLngBounds(props.markers.map((item) => [item.lat, item.lng]))
  for (const ring of props.circles) bounds.extend(L.latLng(ring.lat, ring.lng).toBounds(ring.radiusM * 2))
  if (props.markers.length === 1 && !props.circles.length) {
    map.setView([props.markers[0]!.lat, props.markers[0]!.lng], PIN_ZOOM)
  } else if (bounds.isValid()) {
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
  }
}

/** The view of the focus area. A map that isn't on screen yet (a hidden tab) fits it once it
 *  has a size. */
function fitFocus() {
  if (!L || !map || !props.focus) return
  const points = [...props.focus.polygons.flat(), ...props.focus.points ?? []]
  if (!points.length) return
  wanted = L.latLngBounds(points)
  if (hasSize()) map.fitBounds(wanted, { ...FIT_OPTIONS, animate: false })
}

function hasSize() {
  return Boolean(container.value?.clientWidth && container.value.clientHeight)
}

function drawPin(recentre: boolean) {
  if (!L || !map || !props.editable) return
  const value = pin.value
  if (!value) {
    editMarker?.remove()
    editMarker = undefined
    return
  }
  if (!editMarker) {
    const crisis = props.pinVariant === 'crisis'
    editMarker = L.marker([value.lat, value.lng], {
      icon: crisis ? crisisIcon() : icon('none', true),
      draggable: true,
      keyboard: true,
      zIndexOffset: 1000,
      title: crisis ? `${props.pinLabel}. Drag to move.` : 'Location pin. Drag to move.',
      alt: crisis ? props.pinLabel : 'Location pin',
    }).addTo(map)
    editMarker.on('dragend', () => {
      const position = editMarker!.getLatLng()
      pin.value = round(position.lat, position.lng)
    })
  } else {
    editMarker.setLatLng([value.lat, value.lng])
  }
  if (recentre && props.recentre) {
    // The pin's view replaces a fitted area.
    wanted = undefined
    map.setView([value.lat, value.lng], Math.max(map.getZoom(), PIN_ZOOM))
  }
}

function round(lat: number, lng: number): RaPin {
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }
}

async function init() {
  if (map || !container.value || !settings.value) return
  try {
    const module = await import('leaflet')
    L = (module as unknown as { default?: typeof import('leaflet') }).default ?? module
  } catch {
    loadFailed.value = true
    return
  }
  if (!container.value) return
  map = L.map(container.value, {
    center: DEFAULT_VIEW.center,
    zoom: DEFAULT_VIEW.zoom,
    scrollWheelZoom: props.scrollZoom,
    keyboard: true,
  })
  L.tileLayer(settings.value.tile_url, {
    attribution: settings.value.attribution,
    maxZoom: settings.value.max_zoom,
  })
    .on('tileerror', () => (tilesFailed.value = true))
    .on('tileload', () => (tilesFailed.value = false))
    .addTo(map)
  map.attributionControl.setPrefix(false)
  layer = L.layerGroup().addTo(map)
  canvas = L.canvas({ padding: 0.5 })
  if (props.editable) {
    map.on('click', (event: LeafletMouseEvent) => {
      pin.value = round(event.latlng.lat, event.latlng.lng)
    })
  }
  // An editable map opened on an existing pin (updating a disaster) shows that pin's area
  // (the parent fits it on `ready`), not every place.
  drawMarkers(!(props.editable && pin.value && !props.autoFit))
  drawPin(true)
  fitFocus()
  // Someone moving the map ends a view asked for with fit(): the map then stays where they put it.
  container.value.addEventListener('pointerdown', dropWanted)
  container.value.addEventListener('wheel', dropWanted, { passive: true })
  emit('ready')
}

// A map opened in a dialog starts while the dialog animates: re-measure when its size settles.
let resizeObserver: ResizeObserver | undefined
/** The area asked for with fit(), kept while the map settles: a dialog still animating changes
 *  the map's size after the fit, which would leave the area off-centre or out of view. */
let wanted: import('leaflet').LatLngBounds | undefined
const FIT_OPTIONS = { padding: [60, 60] as [number, number], maxZoom: 16 }
function dropWanted() {
  wanted = undefined
}
function onResize() {
  if (!map) return
  map.invalidateSize({ animate: false })
  if (wanted && hasSize()) map.fitBounds(wanted, { ...FIT_OPTIONS, animate: false })
}
// Printing lays the page out at the paper's width: re-measure so the tiles fill it.
function onPrint() {
  map?.invalidateSize({ animate: false })
}
onMounted(() => {
  init()
  window.addEventListener('beforeprint', onPrint)
  window.addEventListener('afterprint', onPrint)
  if (container.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(container.value)
  }
})
// Back from another in-app tab (docs/tabs.md): the map was off screen, measure it again.
onActivated(() => onResize())
watch(settings, () => init())
watch(() => props.scrollZoom, (on) => {
  if (on) map?.scrollWheelZoom.enable()
  else map?.scrollWheelZoom.disable()
})
watch(() => [props.markers, props.circles], () => drawMarkers(props.autoFit), { deep: true })
watch(() => props.areas, () => drawMarkers(false), { deep: true })
watch(() => props.line, () => drawMarkers(false), { deep: true })
watch(() => props.focus, () => {
  drawMarkers(false)
  fitFocus()
})
watch(() => props.selected, () => drawMarkers(false))
watch(() => props.stations, () => drawMarkers(false), { deep: true })
watch(() => props.places, () => drawMarkers(false), { deep: true })
watch(() => props.news, () => drawMarkers(false), { deep: true })
watch(() => [props.hotspots, props.alerts], () => drawMarkers(false), { deep: true })
watch(pin, (value, previous) => {
  // Typed or reset coordinates move the view; a click or drag already shows the spot.
  const moved = !previous || !value || Math.abs(value.lat - previous.lat) > 0.01 || Math.abs(value.lng - previous.lng) > 0.01
  drawPin(moved)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  container.value?.removeEventListener('pointerdown', dropWanted)
  container.value?.removeEventListener('wheel', dropWanted)
  window.removeEventListener('beforeprint', onPrint)
  window.removeEventListener('afterprint', onPrint)
  if (map) {
    // Leaflet ends a zoom animation from a 250 ms timer that remove() doesn't cancel: leaving the
    // page (or closing a dialog) mid-zoom made that timer read the removed map pane ("Cannot read
    // properties of undefined (reading '_leaflet_pos')"). Stop any pan, mark the zoom as done so
    // the timer does nothing, drop the listeners, then remove the map.
    map.stop()
    ;(map as unknown as { _animatingZoom?: boolean })._animatingZoom = false
    map.off()
    map.remove()
  }
  map = undefined
})

defineExpose({
  /** Zoom to a marker, e.g. when it is picked from the list next to the map. */
  focus(pinToShow: RaPin) {
    wanted = undefined
    map?.setView([pinToShow.lat, pinToShow.lng], Math.max(map.getZoom(), 15))
  },
  /** Show all of these points, e.g. the two ends of a measured distance. */
  fit(pins: RaPin[]) {
    if (!L || !map || !pins.length) return
    wanted = L.latLngBounds(pins.map((item) => [item.lat, item.lng] as [number, number]))
    map.fitBounds(wanted, FIT_OPTIONS)
  },
})
</script>

<template>
  <div class="space-y-2">
    <div
      ref="container"
      role="region"
      :aria-label="label"
      class="ra-map isolate z-0 w-full overflow-hidden rounded-md border border-default bg-elevated"
      :class="[heightClass, { 'cursor-crosshair': editable }]"
    />
    <p
      v-if="settingsError || loadFailed"
      class="flex items-center gap-1.5 text-sm text-muted"
    >
      <UIcon
        name="i-lucide-map-pin-off"
        class="size-4 shrink-0"
      />
      The map couldn't be loaded. The coordinates still work.
    </p>
    <p
      v-else-if="tilesFailed"
      class="flex items-center gap-1.5 text-sm text-muted"
    >
      <UIcon
        name="i-lucide-cloud-off"
        class="size-4 shrink-0"
      />
      Map tiles couldn't load from {{ settings?.tile_url.split('/')[2] ?? 'the tile server' }}. Pins still show, but without the street map.
    </p>
  </div>
</template>

<style>
/* Leaflet's panes use z-index 200-1000; `isolate` on the container keeps them under Nuxt UI
   overlays (modals, menus, toasts). */
.ra-pin {
  background: none;
  border: none;
  filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.35));
}

.ra-radius {
  stroke: var(--ui-text-muted);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
  fill: var(--ui-text-muted);
  fill-opacity: 0.06;
}

.ra-radius-active {
  stroke: var(--ui-primary);
  stroke-width: 2;
  fill: var(--ui-primary);
  fill-opacity: 0.08;
}

.ra-radius-crisis {
  stroke: var(--ui-error);
  stroke-width: 2;
  fill: var(--ui-error);
  fill-opacity: 0.1;
}

/* A disaster waiting for approval: orange and dashed, so it reads as "not confirmed yet"
   without colour too. */
.ra-radius-pending {
  stroke: var(--ui-warning);
  stroke-width: 2;
  stroke-dasharray: 8 5;
  fill: var(--ui-warning);
  fill-opacity: 0.1;
}

/* A BMKG earthquake's alert radius around the selected epicentre: orange and dotted. */
.ra-radius-quake {
  stroke: var(--ui-warning);
  stroke-width: 2;
  stroke-dasharray: 2 6;
  stroke-linecap: round;
  fill: var(--ui-warning);
  fill-opacity: 0.05;
}

/* A WAQI station's area: its band's colour (set on the circle), thin and dashed; the selected
   one thicker, still dashed so it never reads as a disaster's solid area. */
.ra-radius-air {
  stroke-width: 1;
  stroke-dasharray: 3 4;
  fill-opacity: 0.06;
}

.ra-radius-air-active {
  stroke-width: 2.5;
  stroke-dasharray: 6 4;
  fill-opacity: 0.15;
}

/* An emergency contact's place: a coloured disc with its kind's glyph. */
.ra-place {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
}

/* A WAQI station's dot, its AQI inside. */
.ra-aqi {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 20px;
  border-radius: 9999px;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.ra-pin-air.ra-pin-active .ra-aqi {
  box-shadow: 0 0 0 2px var(--ui-primary);
  transform: scale(1.15);
}

/* A GDELT news place: its number of articles in a violet square, and the selected one's radius,
   violet and dashed. */
.ra-news {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 20px;
  border-radius: 4px;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
  background-color: #7c3aed;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.ra-pin-news.ra-pin-active .ra-news {
  box-shadow: 0 0 0 2px var(--ui-primary);
  transform: scale(1.15);
}

.ra-radius-news {
  stroke: #7c3aed;
  stroke-width: 2;
  stroke-dasharray: 6 4;
  fill: #7c3aed;
  fill-opacity: 0.08;
}

/* News of an incident hazard: amber (an incident is local, its radius smaller). */
.ra-news-incident {
  background-color: #b45309;
}

.ra-radius-news-incident {
  stroke: #b45309;
  fill: #b45309;
}

/* A GDACS alert: its event type in a tag of its level's colour (set on the tag), and the
   selected one's radius, dashed in that colour. */
.ra-alert {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 20px;
  border-radius: 4px 4px 4px 0;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
}

.ra-pin-alert.ra-pin-active .ra-alert {
  box-shadow: 0 0 0 2px var(--ui-primary);
  transform: scale(1.15);
}

.ra-radius-alert {
  stroke-width: 2;
  stroke-dasharray: 8 4;
  fill-opacity: 0.06;
}

/* A building's zip code area: a light outline, so the pin and streets stay easy to read. */
.ra-focus {
  stroke: var(--ui-primary);
  stroke-width: 1.5;
  stroke-opacity: 0.7;
  fill: var(--ui-primary);
  fill-opacity: 0.05;
}

/* A BMKG weather warning's area: blue and dashed; the selected one stronger. */
.ra-area {
  stroke: var(--ui-info);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  fill: var(--ui-info);
  fill-opacity: 0.12;
}

.ra-area-active {
  stroke-width: 3;
  stroke-dasharray: none;
  fill-opacity: 0.25;
}

.ra-measure {
  stroke: var(--ui-primary);
  stroke-width: 3;
  stroke-dasharray: 8 6;
  fill: none;
}

.ra-pin-active svg {
  transform: scale(1.2);
  transform-origin: 50% 100%;
}

.ra-pin:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
  border-radius: 9999px;
}

.ra-map.leaflet-container {
  font: inherit;
}

.ra-map .leaflet-control-attribution {
  font-size: 0.6875rem;
}
</style>
