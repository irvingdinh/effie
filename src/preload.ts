import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

contextBridge.exposeInMainWorld("api", {
  invoke: (method: string, payload: unknown) =>
    ipcRenderer.invoke("rpc", { method, payload }),
  on: (callback: (event: unknown) => void) => {
    const listener = (_: IpcRendererEvent, data: unknown) => callback(data);
    ipcRenderer.on("push", listener);
    return () => {
      ipcRenderer.removeListener("push", listener);
    };
  },
});
