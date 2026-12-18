import type { AstraDiceTermResult } from './types.js';

export type RandomIntFn = (min: number, max: number) => number;

export const ALLOWED_FORMULA_VARIABLES = new Set([
  'STR',
  'AGI',
  'VIT',
  'INT',
  'WIS',
  'CHA',
  'LCK',
  'LEVEL',
  'WEAPON_BONUS',
  'MODIFIER',
  'BONUS',
  'ARMOR',
  'PWR',
  'ARM',
  'HP',
  'MAX_HP',
  'BLK',
  'WAVE',
  'ATK',
  'MAG',
  'MRES',
]);

export const SUPPORTED_DICE_SIDES = new Set([4, 6, 8, 10, 12, 20, 100]);

const MAX_DICE_COUNT = 20;
const MAX_DICE_SIDES = 100;
const MAX_FORMULA_LENGTH = 160;

type Token =
  | { type: 'number'; value: number }
  | { type: 'dice'; count: number; sides: number; notation: string }
  | { type: 'var'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(formula: string): Token[] {
  const raw = formula.trim();
  if (!raw) {
    throw new Error('Formula tidak boleh kosong.');
  }
  if (raw.length > MAX_FORMULA_LENGTH) {
    throw new Error(`Formula melebihi panjang maksimal (${MAX_FORMULA_LENGTH} karakter).`);
  }

  const tokens: Token[] = [];
  let idx = 0;

  while (idx < raw.length) {
    const ch = raw[idx];
    if (/\s/.test(ch)) {
      idx++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', op: ch });
      idx++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      idx++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      idx++;
      continue;
    }

    const slice = raw.slice(idx);

    // Dice notation: NdS or dS
    const diceMatch = /^(\d*)d(\d+)\b/i.exec(slice);
    if (diceMatch) {
      const count = diceMatch[1] ? Number.parseInt(diceMatch[1], 10) : 1;
      const sides = Number.parseInt(diceMatch[2], 10);
      if (!Number.isInteger(count) || count < 1 || count > MAX_DICE_COUNT) {
        throw new Error(`Jumlah dadu harus antara 1 dan ${MAX_DICE_COUNT}.`);
      }
      if (!Number.isInteger(sides) || sides < 2 || sides > MAX_DICE_SIDES) {
        throw new Error(`Sisi dadu harus antara 2 dan ${MAX_DICE_SIDES}.`);
      }
      if (!SUPPORTED_DICE_SIDES.has(sides)) {
        throw new Error(`Jenis dadu d${sides} tidak didukung (gunakan d4, d6, d8, d10, d12, d20, d100).`);
      }
      tokens.push({
        type: 'dice',
        count,
        sides,
        notation: `${count}d${sides}`,
      });
      idx += diceMatch[0].length;
      continue;
    }

    // Number literal
    const numMatch = /^\d+(\.\d+)?/.exec(slice);
    if (numMatch) {
      const val = Number.parseFloat(numMatch[0]);
      if (!Number.isFinite(val)) {
        throw new Error('Angka pada formula tidak valid.');
      }
      tokens.push({ type: 'number', value: val });
      idx += numMatch[0].length;
      continue;
    }

    // Identifier variable
    const varMatch = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(slice);
    if (varMatch) {
      const normalized = varMatch[0].toUpperCase();
      if (!ALLOWED_FORMULA_VARIABLES.has(normalized)) {
        throw new Error(`Variabel "${varMatch[0]}" tidak diizinkan dalam formula.`);
      }
      tokens.push({ type: 'var', name: normalized });
      idx += varMatch[0].length;
      continue;
    }

    throw new Error(`Karakter tidak valid dalam formula: "${ch}".`);
  }

  return tokens;
}

class FormulaParser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly vars: Record<string, number>,
    private readonly rng: RandomIntFn | null,
    private readonly rolls: AstraDiceTermResult[]
  ) {}

  parse(): number {
    const val = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error('Token formula berlebih atau sintaks tidak valid.');
    }
    return val;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const t = this.tokens[this.pos];
    this.pos++;
    return t;
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
        this.consume();
        const right = this.parseTerm();
        left = t.op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.op === '*' || t.op === '/')) {
        this.consume();
        const right = this.parseUnary();
        if (t.op === '*') {
          left = left * right;
        } else {
          if (right === 0) {
            throw new Error('Pembagian dengan nol tidak diizinkan dalam formula.');
          }
          left = Math.trunc(left / right);
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const t = this.peek();
    if (t?.type === 'op' && (t.op === '+' || t.op === '-')) {
      this.consume();
      const val = this.parseUnary();
      return t.op === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const t = this.peek();
    if (!t) {
      throw new Error('Formula berakhir tidak terduga.');
    }

    if (t.type === 'number') {
      this.consume();
      return t.value;
    }

    if (t.type === 'var') {
      this.consume();
      return this.vars[t.name] ?? 0;
    }

    if (t.type === 'dice') {
      this.consume();
      if (!this.rng) {
        // Validation pass: return expected minimum value.
        return t.count;
      }
      const individual: number[] = [];
      let sum = 0;
      for (let i = 0; i < t.count; i++) {
        const rolled = this.rng(1, t.sides);
        individual.push(rolled);
        sum += rolled;
      }
      this.rolls.push({
        notation: t.notation,
        sides: t.sides,
        rolls: individual,
      });
      return sum;
    }

    if (t.type === 'lparen') {
      this.consume();
      const val = this.parseExpression();
      const close = this.peek();
      if (close?.type !== 'rparen') {
        throw new Error('Kurung tutup ")" hilang dalam formula.');
      }
      this.consume();
      return val;
    }

    throw new Error('Ekspresi tidak valid dalam formula.');
  }
}

export interface FormulaEvalResult {
  total: number;
  rolls: AstraDiceTermResult[];
  modifiers: number;
  normalizedFormula: string;
}

export function validateFormula(formula: string): { valid: boolean; error?: string } {
  try {
    const tokens = tokenize(formula);
    const dummyVars: Record<string, number> = {};
    for (const v of ALLOWED_FORMULA_VARIABLES) {
      dummyVars[v] = 1;
    }
    const parser = new FormulaParser(tokens, dummyVars, null, []);
    parser.parse();
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Formula tidak valid.',
    };
  }
}

export function evaluateFormula(
  formula: string,
  variables: Record<string, number>,
  rng: RandomIntFn
): FormulaEvalResult {
  const tokens = tokenize(formula);
  const normalizedVars: Record<string, number> = {};
  for (const [k, v] of Object.entries(variables)) {
    normalizedVars[k.toUpperCase()] = Number.isFinite(v) ? v : 0;
  }

  const rolls: AstraDiceTermResult[] = [];
  const parser = new FormulaParser(tokens, normalizedVars, rng, rolls);
  const total = Math.round(parser.parse());
  const diceSum = rolls.reduce(
    (acc, term) => acc + term.rolls.reduce((s, r) => s + r, 0),
    0
  );

  return {
    total,
    rolls,
    modifiers: total - diceSum,
    normalizedFormula: formula.trim(),
  };
}
