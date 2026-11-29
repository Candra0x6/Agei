const WALLET_PROMPT_RULE = "dialog[open]{pointer-events:auto}";
const HIDE_PANEL_RULE = "#mock-control-panel,[aria-controls=mock-control-panel]{display:none!important}";

export function MockPanelGate({ show }: { show: boolean }) {
  return <style>{show ? WALLET_PROMPT_RULE : `${WALLET_PROMPT_RULE}${HIDE_PANEL_RULE}`}</style>;
}
