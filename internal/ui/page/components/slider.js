/**
 * A labelled range that reports its value only when it is released.
 */
export function createSlider({ label, name, min = 0, max = 100, step = 1, format = String, onInput, onChange }) {
  const element = document.createElement("label");
  element.className = `slider ${name}`;
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "range";
  input.min = min;
  input.max = max;
  input.step = step;
  input.setAttribute("aria-label", label);
  const output = document.createElement("output");
  element.append(text, input, output);
  let dragging = false;
  let ceiling = Infinity;

  /**
   * Keeps the knob at or below the cap.
   */
  function hold() {
    if (Number(input.value) > ceiling) {
      input.value = ceiling;
    }
  }

  function show() {
    input.style.setProperty("--level", `${((input.value - input.min) / (input.max - input.min)) * 100}%`);
    output.textContent = format(Number(input.value));
    input.setAttribute("aria-valuetext", output.textContent);
  }

  input.addEventListener("input", (event) => {
    dragging = true;
    hold();
    show();
    onInput?.(Number(input.value), Boolean(event.detail?.wheel));
  });
  for (const end of ["pointerup", "pointercancel", "blur"]) {
    input.addEventListener(end, () => {
      dragging = false;
    });
  }
  input.addEventListener("change", () => {
    dragging = false;
    onChange(Number(input.value));
  });

  function update({ value, enabled, min: floor = min, max: limit = max, cap = null }) {
    input.disabled = !enabled;
    input.max = limit;
    ceiling = cap ?? Infinity;
    if (!dragging) {
      input.min = floor;
      input.value = value;
    }
    hold();
    show();
    if (!enabled) {
      output.textContent = "";
    }
  }

  /**
   * Moves by steps, inside the limits, and reports the new value.
   */
  function move(steps) {
    const before = input.value;
    input.value = Number(before) + steps * step;
    hold();
    if (!input.disabled && input.value !== before) {
      show();
      onChange(Number(input.value));
    }
  }

  return { element, update, move, value: () => Number(input.value), dragging: () => dragging };
}
