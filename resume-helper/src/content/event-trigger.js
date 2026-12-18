export function setNativeValue(element, value) {
  const view = element.ownerDocument.defaultView;
  const prototypes = {
    input: view.HTMLInputElement?.prototype,
    textarea: view.HTMLTextAreaElement?.prototype,
    select: view.HTMLSelectElement?.prototype
  };
  const prototype = prototypes[element.tagName?.toLowerCase()];
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

  if (setter) setter.call(element, value);
  else element.value = value;
}

export function dispatchInputEvents(element) {
  const EventConstructor = element.ownerDocument.defaultView.Event;
  element.dispatchEvent(new EventConstructor("input", { bubbles: true }));
  element.dispatchEvent(new EventConstructor("change", { bubbles: true }));
  element.dispatchEvent(new EventConstructor("blur", { bubbles: true }));
}
