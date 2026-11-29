import { LEDGER_VOCABULARY } from "@/components/ledger/vocabulary";

const ROWS = 64;
const CELLS_PER_ROW = 12;
const ROW_PITCH = 12.49;

type TextureRow = {
  key: number;
  top: number;
  left: number;
  text: string;
};

function buildRows(): TextureRow[] {
  const count = LEDGER_VOCABULARY.length;
  const rows: TextureRow[] = [];
  for (let row = 0; row < ROWS; row++) {
    let text = "";
    for (let cell = 0; cell < CELLS_PER_ROW; cell++) {
      const item = LEDGER_VOCABULARY[(row * 7 + cell * 3) % count] ?? "";
      text += item + " ".repeat(24 + ((row * 5 + cell * 3) % 9));
    }
    rows.push({ key: row, top: row * ROW_PITCH, left: -((row * 37) % 140), text });
  }
  return rows;
}

const TEXTURE_ROWS = buildRows();

export function LedgerTexture() {
  return (
    <div className="ln-texture" aria-hidden="true">
      <div className="ln-texture-in">
        {TEXTURE_ROWS.map((row) => (
          <div key={row.key} className="ln-texture-row" style={{ top: row.top, left: row.left }}>
            {row.text}
          </div>
        ))}
      </div>
    </div>
  );
}
