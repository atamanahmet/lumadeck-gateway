export function createVolume({ onChange }) {
  const element = document.createElement("label");
  element.className = "volume";
  const text = document.createElement("span");
  text.textContent = "Volume";
  const input = document.createElement("input");
  input.type = "range";
  input.min = 0;
  input.max = 100;
  const output = document.createElement("output");
  element.append(text, input, output);
  let dragging = false;

  function show() {
    input.style.setProperty("--level", `${input.value}%`);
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

  function update({ volume, ready }) {
    input.disabled = !ready;
    if (!dragging) {
      input.value = volume;
      show();
    }
    if (!ready) {
      output.textContent = "";
    }
  }

  return { element, update };
}
