<script setup>
import { computed } from 'vue';
import { seatMapPaths } from '../seat-map-paths.js';
import RetroDither from './canvasui/RetroDither.vue';

const props = defineProps({ sections: { type: Array, required: true }, selectedId: { type: String, default: '' } });
const emit = defineEmits(['select']);
const shapes = computed(() => {
  const byKey = new Map(props.sections.map(section => [`${section.tier.id}:${section.id}`, section]));
  return seatMapPaths.map(shape => ({ ...shape, section: byKey.get(shape.key) })).filter(shape => shape.section);
});

function select(section) {
  emit('select', section);
}

function onKeydown(event, section) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    select(section);
  }
}
</script>

<template>
  <RetroDither class="section-map-effect" :radius="0.3" :softness="0.55" :pixel-size="3" :levels="5" :colorize="0.08" :strength="0.8" :base-strength="0.15" :scanlines="0.08" :trail="0.35" :degauss="0.3">
  <svg class="section-map-svg" viewBox="175 245 1275 1640" preserveAspectRatio="xMidYMid meet" role="group" aria-label="臺北大巨蛋互動看台分區圖">
    <rect x="175" y="245" width="1275" height="1640" class="map-background" />
    <path class="map-field-outline" d="M 275 875 C 365 658 544 516 813 490 C 1082 516 1261 658 1351 875 L 1030 1382 C 958 1485 868 1515 813 1515 C 758 1515 668 1485 596 1382 Z" />
    <path class="map-field-line" d="M 329 877 C 440 649 570 553 813 528 C 1056 553 1186 649 1297 877 L 984 1370 C 919 1450 855 1473 813 1473 C 771 1473 707 1450 642 1370 Z" />
    <path class="map-infield-arc" d="M 612 1178 C 642 1085 724 1024 813 1024 C 902 1024 984 1085 1014 1178 L 813 1370 Z" />
    <path class="map-diamond" d="M 813 1071 L 940 1234 L 813 1354 L 686 1234 Z" />
    <path class="map-diamond" d="M 813 1071 L 841 1098 L 829 1110 L 797 1110 L 785 1098 Z" />
    <circle class="map-diamond" cx="813" cy="1234" r="19" />
    <circle class="map-diamond" cx="813" cy="1354" r="28" />
    <circle class="map-diamond" cx="686" cy="1234" r="17" />
    <circle class="map-diamond" cx="940" cy="1234" r="17" />
    <path v-for="shape in shapes" :key="shape.key" class="map-section" :class="[shape.section.tier.id.toLowerCase(), { 'is-selected': selectedId === shape.section.id }]" :d="shape.path" :fill="shape.fill" fill-rule="evenodd" role="button" tabindex="0" :aria-label="`${shape.section.tier.id} · ${shape.section.id} 區`" @click="select(shape.section)" @keydown="onKeydown($event, shape.section)"><title>{{ shape.section.tier.id }} · {{ shape.section.id }} 區</title></path>
    <g v-for="shape in shapes" :key="`${shape.key}-label`" class="map-section-label">
      <text :x="shape.x" :y="shape.y" :class="['map-label', shape.key.split(':')[0].toLowerCase(), { small: shape.key.includes(':S'), edge: shape.key === 'L2:201' || shape.key === 'L2:225' }]" text-anchor="middle" dominant-baseline="central" :fill="shape.key === 'L2:201' || shape.key === 'L2:225' ? '#f4fbf9' : shape.fill === '#59a900' ? '#111' : '#fff'">{{ shape.section.id }}</text>
    </g>
  </svg>
  </RetroDither>
</template>
