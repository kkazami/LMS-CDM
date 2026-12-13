import rawHardware from './data/hardware-parts.json';
import rawLanCable from './data/lan-cable.json';
import type { HardwarePartsData, LanCableData } from './types';

export const HARDWARE_PARTS_DATA: HardwarePartsData = rawHardware as HardwarePartsData;
export const LAN_CABLE_DATA: LanCableData = rawLanCable as unknown as LanCableData;

export function getHardwarePartsData(): HardwarePartsData {
  return HARDWARE_PARTS_DATA;
}

export function getLanCableData(): LanCableData {
  return LAN_CABLE_DATA;
}
