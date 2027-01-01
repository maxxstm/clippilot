/** Was mit dem fertigen Video passiert. iPhone: `output.ios.ts`. */
export const uploadBody = async (blob: Blob): Promise<Blob | ArrayBuffer> => blob;
export const previewUrl = (blob: Blob): string => URL.createObjectURL(blob);
