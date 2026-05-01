/**
 * Bytes ESC/POS para pulso de gaveta (Epson-compatible, pin seleccionable).
 * Envío típico: socket TCP RAW al puerto de la térmica (9100).
 */

/** Pulso estándar pin 0 ( Drawer kick 2 ) */
export const ESC_POS_CASH_DRAWER_PULSE_PIN0 = Object.freeze<number[]>([0x1b, 0x70, 0x00, 0x19, 0xfa]);

/** Pulso estándar pin 1 */
export const ESC_POS_CASH_DRAWER_PULSE_PIN1 = Object.freeze<number[]>([0x1b, 0x70, 0x01, 0x19, 0xfa]);

export function getDrawerPulse(pin: 0 | 1 = 0): number[] {
  return pin === 1 ? [...ESC_POS_CASH_DRAWER_PULSE_PIN1] : [...ESC_POS_CASH_DRAWER_PULSE_PIN0];
}
