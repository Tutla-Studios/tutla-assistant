/** Every unit /convert knows. Values are exact where a definition exists. */

export interface Unit {
  /** What people type, and what the answer shows: "km". */
  symbol: string
  name: string
  /** Other spellings that are accepted. */
  aliases: string[]
  toBase(value: number): number
  fromBase(value: number): number
}

export interface UnitType {
  label: string
  units: Unit[]
}

/** "symbol | name | size in the base unit | alias, alias" */
function linear(label: string, rows: string): UnitType {
  const units = rows.trim().split('\n').map((row) => {
    const [symbol, name, size, aliases = ''] = row.split('|').map((s) => s.trim())
    const [n, d = '1'] = size.split('/')
    const factor = Number(n) / Number(d)
    return {
      symbol,
      name,
      aliases: aliases ? aliases.split(',').map((a) => a.trim()) : [],
      toBase: (v: number) => v * factor,
      fromBase: (v: number) => v / factor,
    }
  })
  return { label, units }
}

const unit = (symbol: string, name: string, aliases: string[], toBase: Unit['toBase'], fromBase: Unit['fromBase']): Unit => ({
  symbol, name, aliases, toBase, fromBase,
})

/** Distance per volume converts directly; volume per distance is the inverse. Base: km per litre. */
const per = (factor: number) => (v: number) => v * factor
const inverse = (factor: number) => (v: number) => factor / v

export const UNIT_TYPES = {
  length: linear('Length', `
    m    | Metre | 1 | meter
    km   | Kilometre | 1000 | kilometer
    dm   | Decimetre | 0.1 | decimeter
    cm   | Centimetre | 0.01 | centimeter
    mm   | Millimetre | 0.001 | millimeter
    µm   | Micrometre | 0.000001 | um, micron, micrometer
    nm   | Nanometre | 0.000000001 | nanometer
    in   | Inch | 0.0254 | inches, "
    ft   | Foot | 0.3048 | feet, '
    yd   | Yard | 0.9144
    mi   | Mile | 1609.344
    nmi  | Nautical mile | 1852
    fath | Fathom | 1.8288
    fur  | Furlong | 201.168
    ch   | Chain | 20.1168
    rd   | Rod | 5.0292
    au   | Astronomical unit | 149597870700
    ly   | Light year | 9460730472580800 | lightyear
    pc   | Parsec | 30856775814913673
    Å    | Ångström | 0.0000000001 | angstrom
    fen-tw   | Fen (Taiwan) | 1/330
    inch-tw  | Inch (Taiwan) | 1/33 | cun
    feet-tw  | Foot (Taiwan) | 10/33 | chi
    jian-tw  | Jian (Taiwan) | 60/33
    inch-jp  | Inch (Japan) | 1/33 | sun
    feet-jp  | Foot (Japan) | 10/33 | shaku
    jian-jp  | Ken (Japan) | 60/33 | ken, jian (japan)
    zhang-jp | Jo (Japan) | 100/33 | zhang (japan)
    ding-jp  | Cho (Japan) | 3600/33 | ding (japan)
    li-jp    | Ri (Japan) | 129600/33 | li (japan)`),

  weight: linear('Weight', `
    kg  | Kilogram | 1 | kilo
    g   | Gram | 0.001
    mg  | Milligram | 0.000001
    µg  | Microgram | 0.000000001 | ug, mcg
    lb  | Pound | 0.45359237 | lbs
    oz  | Ounce | 0.028349523125
    ozt | Troy ounce (gold) | 0.0311034768 | ounce (gold)
    t   | Tonne (metric) | 1000 | tonne, ton, metric ton
    ton-uk | Ton (UK) | 1016.0469088 | long ton
    ton-us | Ton (US) | 907.18474 | short ton
    st  | Stone | 6.35029318
    ct  | Carat | 0.0002
    ct-uk | Carat (UK) | 0.00020519655 | carat (uk)
    gr  | Grain | 0.00006479891
    dr  | Dram | 0.0017718451953125
    cwt-uk | Hundredweight (UK) | 50.80234544
    cwt-us | Hundredweight (US) | 45.359237
    slug | Slug | 14.593902937
    mace-cn  | Mace (China) | 0.005
    tael-cn  | Tael (China) | 0.05
    catty-cn | Catty (China) | 0.5 | jin
    mace-hk  | Mace (Hong Kong) | 0.00377994
    tael-hk  | Tael (Hong Kong) | 0.0377994
    catty-hk | Catty (Hong Kong) | 0.60478982
    tam-hk   | Tam (Hong Kong) | 60.478982
    tael-tw  | Tael (Taiwan) | 0.0375
    catty-tw | Catty (Taiwan) | 0.6
    catty-jp | Kin (Japan) | 0.6 | catty (japan)
    dan-jp   | Tan (Japan) | 60 | dan (japan)
    artel    | Artel (Arab) | 0.5
    baht     | Baht (Thailand) | 0.015
    bale-uk  | Bale (UK) | 326.5865064
    bale-us  | Bale (US) | 217.7243376
    denier-fr  | Denier (France) | 0.001275
    centner-de | Centner (Germany) | 50 | zentner
    gran-de    | Gran (Germany) | 0.00082
    lot-de     | Lot (Germany) | 0.015
    centner-ru | Centner (Russia) | 100
    danaro     | Danaro (Italy) | 0.0011
    etto       | Etto (Italy) | 0.1
    grano      | Grano (Italy) | 0.00005
    arroba     | Arroba (Portugal) | 14.688
    funt       | Funt (Russia) | 0.40951241`),

  temperature: {
    label: 'Temperature',
    units: [
      unit('°C', 'Celsius', ['c', 'centigrade'], (v) => v, (v) => v),
      unit('°F', 'Fahrenheit', ['f'], (v) => ((v - 32) * 5) / 9, (v) => (v * 9) / 5 + 32),
      unit('K', 'Kelvin', [], (v) => v - 273.15, (v) => v + 273.15),
      unit('°R', 'Rankine', ['r'], (v) => ((v - 491.67) * 5) / 9, (v) => ((v + 273.15) * 9) / 5),
      unit('°Ré', 'Réaumur', ['re', 'reaumur'], (v) => v * 1.25, (v) => v * 0.8),
    ],
  },

  area: linear('Area', `
    m²  | Square metre | 1 | m2, sqm, sq meter, square meter
    km² | Square kilometre | 1000000 | km2, sq kilometer, square kilometer
    cm² | Square centimetre | 0.0001 | cm2, square centimeter
    mm² | Square millimetre | 0.000001 | mm2, square millimeter
    in² | Square inch | 0.00064516 | in2, inch2, sq inch
    ft² | Square foot | 0.09290304 | ft2, sqft, sq feet, square feet
    yd² | Square yard | 0.83612736 | yd2, sq yard
    mi² | Square mile | 2589988.110336 | mi2, sq mile
    ac  | Acre | 4046.8564224
    ha  | Hectare | 10000
    a   | Are | 100
    ping   | Ping (Taiwan) | 400/121 | tsubo, pyeong
    fen-tw | Fen (Taiwan) | 96.99173554
    jia    | Jia (Taiwan) | 9699.173554
    mu     | Mu (China) | 2000/3`),

  volume: linear('Volume', `
    L   | Litre | 1 | liter
    mL  | Millilitre | 0.001 | milliliter, cc, cm3, cm³, cubic centimeter
    cL  | Centilitre | 0.01 | centiliter
    m³  | Cubic metre | 1000 | m3, cubic meter
    mm³ | Cubic millimetre | 0.000001 | mm3, cubic millimeter
    in³ | Cubic inch | 0.016387064 | in3, inch3
    ft³ | Cubic foot | 28.316846592 | ft3, feet3, cubic feet
    yd³ | Cubic yard | 764.554857984 | yd3
    gal | Gallon (US) | 3.785411784 | gallon
    gal-uk | Gallon (UK) | 4.54609 | imperial gallon
    qt  | Quart (US) | 0.946352946 | quart
    pt  | Pint (US) | 0.473176473 | pint
    pt-uk | Pint (UK) | 0.56826125
    cup | Cup (US) | 0.2365882365
    fl-oz | Fluid ounce (US) | 0.0295735295625 | floz, fl oz, oz
    fl-oz-uk | Fluid ounce (UK) | 0.0284130625
    tbsp | Tablespoon (US) | 0.01478676478125
    tsp  | Teaspoon (US) | 0.00492892159375
    bbl  | Oil barrel | 158.987294928 | barrel`),

  speed: linear('Speed', `
    km/h   | Kilometre per hour | 1/3.6 | kmh, kph, kmph
    m/s    | Metre per second | 1 | mps
    mph    | Mile per hour | 0.44704 | mi/h
    kn     | Knot | 1852/3600 | kt
    ft/s   | Foot per second | 0.3048 | fps
    in/s   | Inch per second | 0.0254
    km/s   | Kilometre per second | 1000
    km/min | Kilometre per minute | 1000/60
    m/min  | Metre per minute | 1/60
    mi/s   | Mile per second | 1609.344
    mi/min | Mile per minute | 26.8224
    Ma     | Mach (sea level) | 340.29 | mach
    c      | Speed of light | 299792458`),

  fuel: {
    label: 'Fuel economy',
    units: [
      unit('km/L', 'Kilometre per litre', ['kml', 'kmpl'], per(1), per(1)),
      unit('L/100km', 'Litres per 100 km', ['l/100', 'l per 100km'], inverse(100), inverse(100)),
      unit('mpg', 'Mile per gallon (US)', ['mi/gal', 'mpg-us'], per(1.609344 / 3.785411784), per(3.785411784 / 1.609344)),
      unit('mpg-uk', 'Mile per gallon (UK)', ['mi/gal (uk)'], per(1.609344 / 4.54609), per(4.54609 / 1.609344)),
      unit('km/gal', 'Kilometre per gallon (US)', [], per(1 / 3.785411784), per(3.785411784)),
      unit('mi/L', 'Mile per litre', ['ml/l'], per(1.609344), per(1 / 1.609344)),
    ],
  },

  pressure: linear('Pressure', `
    Pa   | Pascal | 1
    kPa  | Kilopascal | 1000
    MPa  | Megapascal | 1000000
    hPa  | Hectopascal | 100
    bar  | Bar | 100000
    mbar | Millibar | 100
    atm  | Atmosphere | 101325
    psi  | Pound per square inch | 6894.757293168
    psf  | Pound per square foot | 47.88025898
    mmHg | Millimetre of mercury | 133.322387415
    inHg | Inch of mercury | 3386.389
    Torr | Torr | 101325/760`),

  time: linear('Time', `
    s   | Second | 1 | sec
    ms  | Millisecond | 0.001
    µs  | Microsecond | 0.000001 | us
    ns  | Nanosecond | 0.000000001
    min | Minute | 60
    h   | Hour | 3600 | hr
    d   | Day | 86400
    wk  | Week | 604800
    fortnight | Fortnight | 1209600
    mo  | Month (average) | 2629746
    yr  | Year (average) | 31556952 | y
    decade  | Decade | 315569520
    century | Century | 3155695200 | centuries`),

  data: linear('Data size', `
    B   | Byte | 8
    bit | Bit | 1 | b
    kB  | Kilobyte (1000) | 8000
    MB  | Megabyte (1000) | 8000000
    GB  | Gigabyte (1000) | 8000000000
    TB  | Terabyte (1000) | 8000000000000
    PB  | Petabyte (1000) | 8000000000000000
    KiB | Kibibyte (1024) | 8192
    MiB | Mebibyte (1024) | 8388608
    GiB | Gibibyte (1024) | 8589934592
    TiB | Tebibyte (1024) | 8796093022208
    PiB | Pebibyte (1024) | 9007199254740992
    kbit | Kilobit | 1000
    Mbit | Megabit | 1000000
    Gbit | Gigabit | 1000000000`),

  datarate: linear('Data speed', `
    Mbps | Megabit per second | 1000000 | mbit/s
    Gbps | Gigabit per second | 1000000000 | gbit/s
    kbps | Kilobit per second | 1000 | kbit/s
    bps  | Bit per second | 1
    MB/s | Megabyte per second | 8000000
    GB/s | Gigabyte per second | 8000000000
    kB/s | Kilobyte per second | 8000
    MiB/s | Mebibyte per second | 8388608
    KiB/s | Kibibyte per second | 8192`),

  energy: linear('Energy', `
    J    | Joule | 1
    kJ   | Kilojoule | 1000
    MJ   | Megajoule | 1000000
    cal  | Calorie | 4.184
    kcal | Kilocalorie (food calorie) | 4184
    Wh   | Watt hour | 3600
    kWh  | Kilowatt hour | 3600000
    BTU  | British thermal unit | 1055.05585262
    eV   | Electronvolt | 1.602176634e-19
    ft-lb | Foot-pound | 1.3558179483314
    tnt  | Ton of TNT | 4184000000
    therm | Therm | 105505585.262`),

  power: linear('Power', `
    W   | Watt | 1
    mW  | Milliwatt | 0.001
    kW  | Kilowatt | 1000
    MW  | Megawatt | 1000000
    GW  | Gigawatt | 1000000000
    hp  | Horsepower (mechanical) | 745.69987158227
    PS  | Horsepower (metric) | 735.49875
    BTU/h | BTU per hour | 0.29307107017`),

  force: linear('Force', `
    N   | Newton | 1
    kN  | Kilonewton | 1000
    lbf | Pound-force | 4.4482216152605
    kgf | Kilogram-force | 9.80665
    dyn | Dyne | 0.00001
    ozf | Ounce-force | 0.27801385095378`),

  torque: linear('Torque', `
    Nm     | Newton metre | 1 | n·m, newton meter
    lbf-ft | Pound-foot | 1.3558179483314 | lb-ft, ft-lb
    lbf-in | Pound-inch | 0.1129848290276 | lb-in
    kgf-m  | Kilogram-force metre | 9.80665
    kgf-cm | Kilogram-force centimetre | 0.0980665`),

  angle: linear('Angle', `
    °      | Degree | ${Math.PI / 180} | deg
    rad    | Radian | 1
    grad   | Gradian | ${Math.PI / 200} | gon
    turn   | Turn | ${Math.PI * 2} | rev, revolution
    arcmin | Arcminute | ${Math.PI / 10800}
    arcsec | Arcsecond | ${Math.PI / 648000}
    mrad   | Milliradian | 0.001`),

  frequency: linear('Frequency', `
    Hz  | Hertz | 1
    kHz | Kilohertz | 1000
    MHz | Megahertz | 1000000
    GHz | Gigahertz | 1000000000
    rpm | Revolution per minute | 1/60
    bpm | Beat per minute | 1/60`),

  density: linear('Density', `
    kg/m³  | Kilogram per cubic metre | 1 | kg/m3
    g/cm³  | Gram per cubic centimetre | 1000 | g/cm3, g/ml
    g/L    | Gram per litre | 1
    lb/ft³ | Pound per cubic foot | 16.01846337396 | lb/ft3
    lb/in³ | Pound per cubic inch | 27679.904710191 | lb/in3
    lb/gal | Pound per gallon (US) | 119.82642731689`),

  acceleration: linear('Acceleration', `
    m/s²  | Metre per second squared | 1 | m/s2
    g     | Standard gravity | 9.80665 | g-force
    ft/s² | Foot per second squared | 0.3048 | ft/s2
    km/h/s | Kilometre per hour per second | 1/3.6
    Gal   | Gal | 0.01`),

  flow: linear('Flow rate', `
    L/min  | Litre per minute | 1 | lpm
    L/s    | Litre per second | 60
    L/h    | Litre per hour | 1/60
    m³/h   | Cubic metre per hour | 1000/60 | m3/h
    m³/s   | Cubic metre per second | 60000 | m3/s
    gpm    | Gallon per minute (US) | 3.785411784 | gal/min
    cfm    | Cubic foot per minute | 28.316846592 | ft³/min`),
} satisfies Record<string, UnitType>

const clean = (s: string) => s.trim().toLowerCase().replace(/²/g, '2').replace(/³/g, '3').replace(/\s+/g, ' ')

const plurals = (u: Unit) => [u.name, ...u.aliases].flatMap((n) => [n, `${n}s`, `${n}es`])

/** Find a unit by what someone typed. Exact symbols win, because "mW" is not "MW". */
export function findUnit(type: UnitType, typed: string): Unit | undefined {
  const exact = typed.trim()
  const query = clean(typed)
  return (
    type.units.find((u) => u.symbol === exact) ??
    type.units.find((u) => clean(u.symbol) === query) ??
    type.units.find((u) => plurals(u).some((n) => clean(n) === query)) ??
    // Text left over from a suggestion, "Kilometre (km)".
    type.units.find((u) => clean(unitLabel(u)) === query)
  )
}

export const unitLabel = (u: Unit) => `${u.name} (${u.symbol})`

/** Suggestions for a half-typed unit, best matches first. */
export function searchUnits(type: UnitType, typed: string): Unit[] {
  const query = clean(typed)
  if (!query) return type.units
  const rank = (u: Unit) => {
    const words = [u.symbol, ...plurals(u)].map(clean)
    if (u.symbol === typed.trim()) return 0
    if (words.includes(query)) return 1
    if (words.some((w) => w.startsWith(query))) return 2
    return words.some((w) => w.includes(query)) ? 3 : 4
  }
  return type.units
    .map((u) => ({ u, rank: rank(u) }))
    .filter((x) => x.rank < 4)
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.u)
}

/** 1234.5678 → "1,234.5678"; keeps very big and very small numbers readable. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return 'not possible'
  const size = Math.abs(value)
  if (size !== 0 && (size >= 1e15 || size < 1e-6)) return value.toExponential(6).replace(/\.?0+e/, 'e').replace('e+', 'e')
  return value.toLocaleString('en', { maximumSignificantDigits: size >= 1e6 ? 15 : 10, maximumFractionDigits: 10 })
}
