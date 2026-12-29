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

  function show() {
    input.style.setProperty("--level", `${((input.value - min) / (input.max - min)) * 100}%`);
    output.textContent = format(Number(input.value));
    input.setAttribute("aria-valuetext", output.textContent);
  }

  input.addEventListener("input", () => {
    dragging = true;
    show();
    onInput?.(Number(input.value));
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

  function update({ value, enabled, max: limit = max }) {
    input.disabled = !enabled;
    input.max = limit;
    if (!dragging) {
      input.value = value;
      show();
    }
    if (!enabled) {
      output.textContent = "";
    }
  }

  return { element, update, value: () => Number(input.value), dragging: () => dragging };
}
