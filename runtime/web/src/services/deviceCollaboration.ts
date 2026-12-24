import { protectedJSON } from "./api";
import { appPath } from "./base";

export type Device = { id: string; name: string; online: boolean; project: string };
export type DeviceSettings = {
  enabled: boolean; root: string; agent: string; model: string;
  mode: string; effort: string; fast_service: "" | "on" | "off";
};
type Preferences = { settings: DeviceSettings; projects: { id: string; name: string }[] };
const path = "/api/device-collaboration";

export function listDevices(signal?: AbortSignal) {
  return protectedJSON<Device[]>(appPath(path), { signal });
}
export function deviceSettings() {
  return protectedJSON<Preferences>(appPath(path + "/settings"));
}
export function saveDeviceSettings(settings: DeviceSettings) {
  return protectedJSON<DeviceSettings>(appPath(path + "/settings"), {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
  });
}
export function checkDeviceMention(text: string) {
  return protectedJSON(appPath(path + "/check"), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
  });
}
