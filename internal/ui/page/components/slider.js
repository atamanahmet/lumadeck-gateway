/**
 * A labelled range that reports its value only when it is released.
 */
export function createSlider({ label, name, min = 0, max = 100, onChange }) {
  const element = document.createElement("label");
  element.className = `slider ${name}`;
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "range";
  input.min = min;
  input.max = max;
  const output = document.createElement("output");
  element.append(text, input, output);
  let dragging = false;

  function show() {
    input.style.setProperty("--level", `${((input.value - min) / (max - min)) * 100}%`);
    output.textContent = input.value;
  }

  input.addEventListener("input", () => {
    dragging = true;
    show();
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

  function update({ value, enabled }) {
    input.disabled = !enabled;
    if (!dragging) {
      input.value = value;
      show();
    }
    if (!enabled) {
      output.textContent = "";
    }
  }

  return { element, update, value: () => Number(input.value) };
}
