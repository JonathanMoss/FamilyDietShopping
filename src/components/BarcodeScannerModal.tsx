"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Flashlight, ImagePlus, RefreshCw, ShieldAlert, X } from "lucide-react";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement | ImageBitmap): Promise<Array<{ rawValue?: string }>>;
}

type NativeBarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => NativeBarcodeDetector;

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const zxingStopRef = useRef<(() => void) | null>(null);
  const detectedRef = useRef(false);

  const [status, setStatus] = useState<string>("Starting camera...");
  const [error, setError] = useState<string>("");
  const [insecureContext, setInsecureContext] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [photoBusy, setPhotoBusy] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (zxingStopRef.current) {
      try {
        zxingStopRef.current();
      } catch {
        // ignore
      }
      zxingStopRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleFoundCode = useCallback(
    (raw: string) => {
      const cleaned = raw.replace(/\D/g, "");
      if (cleaned.length < 8 || cleaned.length > 14 || detectedRef.current) return;
      detectedRef.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(80);
        } catch {
          // ignore
        }
      }
      stopCamera();
      onDetected(cleaned);
    },
    [onDetected, stopCamera]
  );

  const startScanner = useCallback(
    async (deviceId?: string) => {
      stopCamera();
      detectedRef.current = false;
      setError("");
      setStatus("Starting rear camera...");

      if (typeof window === "undefined") return;

      const isSecure =
        window.isSecureContext ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setInsecureContext(!isSecure);
        setError(
          !isSecure
            ? "Live camera requires HTTPS (or localhost). Use 'Snap / Upload Barcode Photo' below over LAN HTTP, or access your homeserver via HTTPS."
            : "Camera access is not available in this browser."
        );
        setStatus("");
        return;
      }

      setInsecureContext(false);

      try {
        const videoConstraints: MediaTrackConstraints = deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
        streamRef.current = stream;

        // Populate available video cameras for switching
        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          setDevices(allDevices.filter((d) => d.kind === "videoinput"));
        } catch {
          // ignore
        }

        // Check torch capability
        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === "function") {
          const caps = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps.torch));
        }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        // Prefer native BarcodeDetector when available (Android Chrome / Desktop Chromium)
        const NativeDetector = (
          window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }
        ).BarcodeDetector;

        if (NativeDetector) {
          try {
            const detector = new NativeDetector({
              formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
            });
            setStatus("Point camera at a product barcode...");
            let lastTick = 0;

            const scanLoop = async (ts: number) => {
              if (detectedRef.current || !videoRef.current || !streamRef.current) return;
              if (ts - lastTick >= 180 && videoRef.current.readyState >= 2) {
                lastTick = ts;
                try {
                  const found = await detector.detect(videoRef.current);
                  if (found.length > 0 && found[0].rawValue) {
                    handleFoundCode(found[0].rawValue);
                    return;
                  }
                } catch {
                  // transient frame error
                }
              }
              rafRef.current = requestAnimationFrame(scanLoop);
            };
            rafRef.current = requestAnimationFrame(scanLoop);
            return;
          } catch {
            // Fall through to ZXing if native BarcodeDetector fails format init
          }
        }

        // Cross-browser fallback via @zxing/browser (works on iOS Safari & Firefox)
        setStatus("Point camera at a product barcode...");
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([import("@zxing/browser"), import("@zxing/library")]);

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 200,
        });
        const controls = await reader.decodeFromStream(stream, video, (result) => {
          if (result) {
            handleFoundCode(result.getText());
          }
        });
        zxingStopRef.current = () => controls.stop();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access or use the photo upload button below."
            : err instanceof Error
              ? err.message
              : "Could not start camera.";
        setError(msg);
        setStatus("");
      }
    },
    [handleFoundCode, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    startScanner(selectedDeviceId || undefined);
    return () => stopCamera();
  }, [open, selectedDeviceId, startScanner, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function cycleCamera() {
    if (devices.length < 2) return;
    const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const next = devices[(idx + 1) % devices.length];
    if (next) setSelectedDeviceId(next.deviceId);
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setError("");
    const url = URL.createObjectURL(file);
    try {
      // Try native BarcodeDetector first on ImageBitmap, then ZXing
      const NativeDetector = (
        window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }
      ).BarcodeDetector;
      if (NativeDetector && typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(file);
          const detector = new NativeDetector({
            formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
          });
          const found = await detector.detect(bitmap);
          bitmap.close();
          if (found.length > 0 && found[0].rawValue) {
            handleFoundCode(found[0].rawValue);
            return;
          }
        } catch {
          // Fall through to ZXing
        }
      }

      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
        await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      const reader = new BrowserMultiFormatReader(hints);
      const result = await reader.decodeFromImageUrl(url);
      if (result) {
        handleFoundCode(result.getText());
      } else {
        setError("Could not detect a barcode in that photo. Try a sharper, closer shot.");
      }
    } catch {
      setError("No barcode found in that photo. Try holding the barcode flat in good lighting.");
    } finally {
      URL.revokeObjectURL(url);
      setPhotoBusy(false);
      e.target.value = "";
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-teal-700" />
            <h3 className="text-base font-bold text-stone-900">Scan UK Product Barcode</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative aspect-[4/3] w-full bg-stone-950">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="h-full w-full object-cover"
          />

          {/* Scanning Guide Overlay */}
          {!error && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-32 w-4/5 max-w-[280px] rounded-2xl border-2 border-teal-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
                <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-teal-400/80" />
              </div>
            </div>
          )}

          {/* Torch & Switch Camera controls */}
          {!error && (torchSupported || devices.length > 1) && (
            <div className="absolute right-3 bottom-3 flex gap-2">
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`rounded-full p-2.5 shadow-md ${
                    torchOn ? "bg-amber-400 text-stone-950" : "bg-black/60 text-white"
                  }`}
                  aria-label="Toggle flashlight"
                >
                  <Flashlight className="h-4 w-4" />
                </button>
              )}
              {devices.length > 1 && (
                <button
                  type="button"
                  onClick={cycleCamera}
                  className="rounded-full bg-black/60 p-2.5 text-white shadow-md"
                  aria-label="Switch camera"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 p-4">
          {status && !error && (
            <p className="text-center text-xs font-medium text-stone-600">{status}</p>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">{error}</p>
                {insecureContext && (
                  <p className="mt-1 text-[11px] text-amber-800">
                    Tip: To enable live camera on phones on your LAN, serve the app behind HTTPS (e.g. Caddy, Nginx, Traefik, or Tailscale Serve).
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Photo Capture Fallback (works even on plain LAN HTTP!) */}
          <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-100">
            <ImagePlus className="h-4 w-4 text-teal-700" />
            <span>
              {photoBusy ? "Reading barcode from photo..." : "Snap / Upload Barcode Photo"}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoUpload}
              disabled={photoBusy}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
