export function armCards(items: Iterable<Element>) {
  for (const item of items) item.setAttribute("data-armed", "");
}

export function drawCards(items: Iterable<Element>) {
  for (const item of items) item.setAttribute("data-in", "");
}

export function disarmCards(items: Iterable<Element>) {
  for (const item of items) {
    item.removeAttribute("data-armed");
    item.removeAttribute("data-in");
    item.removeAttribute("data-sheen");
  }
}

export function sheen(card: Element) {
  card.removeAttribute("data-sheen");
  void card.getBoundingClientRect();
  card.setAttribute("data-sheen", "");
}
