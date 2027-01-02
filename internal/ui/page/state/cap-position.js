export const markerStyles = [["numbered", "Line with number"], ["line", "Line"], ["ring", "Ring"], ["hatch", "Hatch only"]];

/**
 * Whether the volume knob reaches into the drag area of the marker. travel is
 * the way of the knob in pixels, reach half the drag area plus half the knob.
 */
export const knobNear = (volume, max, travel, reach) => (Math.abs(max - volume) / 100) * travel < reach;
