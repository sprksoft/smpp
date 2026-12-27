const PRESSURE_STEPS = 10;
const DECAY = 1.5;
const MAX_WIND = 340;
const PUSH = 0.38;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export class WindField {
  private columns = 0;
  private rows = 0;
  private u = new Float32Array(0);
  private v = new Float32Array(0);
  private nextU = new Float32Array(0);
  private nextV = new Float32Array(0);
  private pressure = new Float32Array(0);
  private divergence = new Float32Array(0);
  private energy = 0;
  private shocks: { x: number; y: number; age: number; force: number }[] = [];

  constructor(
    private readonly cell = 14,
    private readonly pushRadius = 30
  ) {}

  resize(width: number, height: number) {
    this.columns = Math.ceil(width / this.cell) + 2;
    this.rows = Math.ceil(height / this.cell) + 2;
    const size = this.columns * this.rows;
    this.u = new Float32Array(size);
    this.v = new Float32Array(size);
    this.nextU = new Float32Array(size);
    this.nextV = new Float32Array(size);
    this.pressure = new Float32Array(size);
    this.divergence = new Float32Array(size);
    this.energy = 0;
  }

  push(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    velocityX: number,
    velocityY: number
  ) {
    const windX = clamp(velocityX * PUSH, -MAX_WIND, MAX_WIND);
    const windY = clamp(velocityY * PUSH, -MAX_WIND, MAX_WIND);
    const dx = toX - fromX;
    const dy = toY - fromY;
    const lengthSquared = dx * dx + dy * dy || 1;
    const reach = this.pushRadius * 2;
    const firstRow = this.cellIndex(Math.min(fromY, toY) - reach, this.rows);
    const lastRow = this.cellIndex(Math.max(fromY, toY) + reach, this.rows);
    const firstColumn = this.cellIndex(
      Math.min(fromX, toX) - reach,
      this.columns
    );
    const lastColumn = this.cellIndex(
      Math.max(fromX, toX) + reach,
      this.columns
    );
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const x = (column - 0.5) * this.cell;
        const y = (row - 0.5) * this.cell;
        const along = clamp(
          ((x - fromX) * dx + (y - fromY) * dy) / lengthSquared,
          0,
          1
        );
        const distance = Math.hypot(
          x - fromX - dx * along,
          y - fromY - dy * along
        );
        const weight = Math.exp(-((distance / this.pushRadius) ** 2)) * 0.7;
        if (weight < 0.02) continue;
        const i = row * this.columns + column;
        this.u[i] = this.u[i]! + (windX - this.u[i]!) * weight;
        this.v[i] = this.v[i]! + (windY - this.v[i]!) * weight;
      }
    }
    this.energy = 1;
  }

  shock(x: number, y: number, force: number) {
    if (this.shocks.length < 12) this.shocks.push({ x, y, age: 0, force });
  }

  step(seconds: number) {
    if (this.shocks.length) {
      for (const shock of this.shocks) shock.age += seconds;
      this.shocks = this.shocks.filter((shock) => shock.age < 0.7);
    }
    if (this.energy < 0.005) return;
    const { columns, rows, u, v, nextU, nextV, pressure, divergence } = this;
    const keep = Math.exp(-DECAY * seconds);
    this.energy *= keep;
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const i = row * columns + column;
        const x = column - (u[i]! * seconds) / this.cell;
        const y = row - (v[i]! * seconds) / this.cell;
        nextU[i] = this.sampleGrid(u, x, y) * keep;
        nextV[i] = this.sampleGrid(v, x, y) * keep;
      }
    }
    pressure.fill(0);
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const i = row * columns + column;
        divergence[i] =
          (nextU[i + 1]! -
            nextU[i - 1]! +
            nextV[i + columns]! -
            nextV[i - columns]!) /
          2;
      }
    }
    for (let round = 0; round < PRESSURE_STEPS; round++) {
      for (let row = 1; row < rows - 1; row++) {
        for (let column = 1; column < columns - 1; column++) {
          const i = row * columns + column;
          pressure[i] =
            (pressure[i - 1]! +
              pressure[i + 1]! +
              pressure[i - columns]! +
              pressure[i + columns]! -
              divergence[i]!) /
            4;
        }
      }
    }
    for (let row = 1; row < rows - 1; row++) {
      for (let column = 1; column < columns - 1; column++) {
        const i = row * columns + column;
        nextU[i] = nextU[i]! - (pressure[i + 1]! - pressure[i - 1]!) / 2;
        nextV[i] =
          nextV[i]! - (pressure[i + columns]! - pressure[i - columns]!) / 2;
      }
    }
    this.u = nextU;
    this.v = nextV;
    this.nextU = u;
    this.nextV = v;
  }

  at(x: number, y: number): [number, number] {
    let shockX = 0;
    let shockY = 0;
    for (const shock of this.shocks) {
      const dx = x - shock.x;
      const dy = y - shock.y;
      const distance = Math.hypot(dx, dy) || 1;
      const front = (distance - shock.age * 380) / 45;
      if (Math.abs(front) > 2.5) continue;
      const speed =
        shock.force * Math.exp(-front * front) * Math.exp(-shock.age * 4);
      shockX += (dx / distance) * speed;
      shockY += (dy / distance) * speed;
    }
    if (this.energy < 0.005) return [shockX, shockY];
    const column = x / this.cell + 0.5;
    const row = y / this.cell + 0.5;
    return [
      this.sampleGrid(this.u, column, row) + shockX,
      this.sampleGrid(this.v, column, row) + shockY,
    ];
  }

  private cellIndex(position: number, count: number) {
    return clamp(Math.round(position / this.cell + 0.5), 1, count - 2);
  }

  private sampleGrid(values: Float32Array, column: number, row: number) {
    const x = clamp(column, 0, this.columns - 1.001);
    const y = clamp(row, 0, this.rows - 1.001);
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const i = top * this.columns + left;
    return (
      (values[i]! * (1 - fx) + values[i + 1]! * fx) * (1 - fy) +
      (values[i + this.columns]! * (1 - fx) +
        values[i + this.columns + 1]! * fx) *
        fy
    );
  }
}
