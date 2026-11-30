import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import type { LiquidGlassSettings, LiquidGlassPresetId } from '../types';

const STORAGE_KEY = 'reftha_liquid_glass_settings_v1';

export const LIQUID_GLASS_PRESETS: Record<
  Exclude<LiquidGlassPresetId, 'custom'>,
  {
    name: string;
    subtitle: string;
    settings: Omit<LiquidGlassSettings, 'mode' | 'preset'>;
  }
> = {
  'apple-liquid': {
    name: 'Apple Liquid',
    subtitle: 'visionOS & iOS 26 Balanced Refraction',
    settings: {
      edgeIntensity: 0.045,
      rimIntensity: 0.12,
      baseIntensity: 0.015,
      edgeDistance: 0.22,
      rimDistance: 0.85,
      cornerBoost: 0.055,
      rippleEffect: 0.08,
      blurRadius: 8,
      tintOpacity: 0.22
    }
  },
  'crystal-clear': {
    name: 'Crystal Clear',
    subtitle: 'Ultra-Transparent Pure Droplet Lens',
    settings: {
      edgeIntensity: 0.06,
      rimIntensity: 0.15,
      baseIntensity: 0.02,
      edgeDistance: 0.25,
      rimDistance: 0.9,
      cornerBoost: 0.075,
      rippleEffect: 0.05,
      blurRadius: 4,
      tintOpacity: 0.12
    }
  },
  'hyper-lens': {
    name: 'Hyper Lens',
    subtitle: 'High Edge Refraction & Ripple Warp',
    settings: {
      edgeIntensity: 0.09,
      rimIntensity: 0.18,
      baseIntensity: 0.04,
      edgeDistance: 0.34,
      rimDistance: 1.2,
      cornerBoost: 0.095,
      rippleEffect: 0.24,
      blurRadius: 6,
      tintOpacity: 0.18
    }
  },
  'deep-frost': {
    name: 'Deep Frost',
    subtitle: 'Soft Diffused Satin Glass',
    settings: {
      edgeIntensity: 0.025,
      rimIntensity: 0.09,
      baseIntensity: 0.008,
      edgeDistance: 0.16,
      rimDistance: 0.65,
      cornerBoost: 0.03,
      rippleEffect: 0.03,
      blurRadius: 16,
      tintOpacity: 0.38
    }
  }
};

export const DEFAULT_LIQUID_GLASS_SETTINGS: LiquidGlassSettings = {
  mode: 'liquid-glass',
  preset: 'apple-liquid',
  ...LIQUID_GLASS_PRESETS['apple-liquid'].settings
};

function loadInitialSettings(): LiquidGlassSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LIQUID_GLASS_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LIQUID_GLASS_SETTINGS,
      ...parsed
    };
  } catch {
    return DEFAULT_LIQUID_GLASS_SETTINGS;
  }
}

interface LiquidGlassContextValue {
  settings: LiquidGlassSettings;
  updateSettings: (partial: Partial<LiquidGlassSettings>) => void;
  applyPreset: (presetId: Exclude<LiquidGlassPresetId, 'custom'>) => void;
  resetSettings: () => void;
  isLiquidGlass: boolean;
  /** Style helper for app-level glass containers (header, floating dock, modals, dropdowns) */
  getSurfaceStyle: (options?: {
    tintHex?: string;
    customTintOpacity?: number;
    elevated?: boolean;
    isInteractiveActive?: boolean;
  }) => React.CSSProperties;
}

const LiquidGlassContext = createContext<LiquidGlassContextValue>({
  settings: DEFAULT_LIQUID_GLASS_SETTINGS,
  updateSettings: () => {},
  applyPreset: () => {},
  resetSettings: () => {},
  isLiquidGlass: true,
  getSurfaceStyle: () => ({})
});

export const useLiquidGlass = () => useContext(LiquidGlassContext);

/**
 * Generates a 2D Signed Distance Field (SDF) optical refraction & normal displacement map
 * implementing the shader mathematics from dashersw/liquid-glass-js:
 * - Rounded Rectangle SDF edge refraction falloff (edgeIntensity, edgeDistance)
 * - Corner curvature caustic boost (cornerBoost)
 * - Center convex lens warp (baseIntensity)
 * - Surface liquid ripple wave simulation (rippleEffect)
 */
function generateRefractionDisplacementMap(settings: LiquidGlassSettings): string {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  const {
    edgeIntensity,
    baseIntensity,
    edgeDistance,
    cornerBoost,
    rippleEffect
  } = settings;

  const cornerRadius = 0.2;
  const halfBoxX = 0.5 - cornerRadius;
  const halfBoxY = 0.5 - cornerRadius;
  const safeEdgeDist = Math.max(0.05, edgeDistance);

  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const py = v - 0.5;
    const absPy = Math.abs(py);

    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const px = u - 0.5;
      const absPx = Math.abs(px);

      // 1. Signed Distance Field (SDF) for rounded rectangle
      const qx = absPx - halfBoxX;
      const qy = absPy - halfBoxY;
      const maxQx = Math.max(qx, 0);
      const maxQy = Math.max(qy, 0);
      const outDist = Math.hypot(maxQx, maxQy);
      const inDist = Math.min(Math.max(qx, qy), 0);
      const sdf = outDist + inDist - cornerRadius;

      // Distance inward from the shape boundary [0..0.5]
      const distFromEdge = Math.max(0, -sdf);

      // Smooth outward surface normal vector (nx, ny)
      const lenP = Math.hypot(px, py) || 1;
      let nx = px / lenP;
      let ny = py / lenP;

      if (qx > 0 && qy > 0 && outDist > 0.0001) {
        nx = (px < 0 ? -1 : 1) * (maxQx / outDist);
        ny = (py < 0 ? -1 : 1) * (maxQy / outDist);
      } else if (qx > qy) {
        nx = px < 0 ? -1 : 1;
        ny = py * 0.65;
      } else {
        nx = px * 0.65;
        ny = py < 0 ? -1 : 1;
      }

      // 2. Edge refraction falloff curve (dashersw edgeIntensity & edgeDistance)
      const edgeNorm = Math.max(0, Math.min(1, 1 - distFromEdge / safeEdgeDist));
      // Smoothstep curve for physical glass meniscus
      const edgeCurve = edgeNorm * edgeNorm * (3 - 2 * edgeNorm);
      const edgeStrength = edgeCurve * (edgeIntensity * 9.5);

      // 3. Corner refraction boost (dashersw cornerBoost)
      const cornerX = Math.max(0, (absPx - 0.24) / 0.26);
      const cornerY = Math.max(0, (absPy - 0.24) / 0.26);
      const cornerMask = cornerX * cornerY;
      const cornerStrength = cornerMask * (cornerBoost * 10.5);

      // 4. Center lens distortion (dashersw baseIntensity)
      const centerLens = baseIntensity * 8.0;

      // 5. Surface ripple simulation (dashersw rippleEffect)
      const rippleX =
        Math.sin(v * 18.0 + u * 8.0) * Math.cos(u * 12.0) * (rippleEffect * 0.22);
      const rippleY =
        Math.cos(u * 18.0 - v * 8.0) * Math.sin(v * 12.0) * (rippleEffect * 0.22);

      // Total optical displacement in [-1, 1]
      const totalEdge = edgeStrength + cornerStrength;
      const dx = Math.max(-1, Math.min(1, -nx * totalEdge - px * centerLens + rippleX));
      const dy = Math.max(-1, Math.min(1, -ny * totalEdge - py * centerLens + rippleY));

      const idx = (y * size + x) * 4;
      // 128 is exact zero displacement in sRGB
      data[idx] = Math.round(128 + dx * 127);     // R -> X channel displacement
      data[idx + 1] = Math.round(128 + dy * 127); // G -> Y channel displacement
      data[idx + 2] = 128;                        // B -> neutral
      data[idx + 3] = 255;                        // A -> opaque
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export const LiquidGlassProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<LiquidGlassSettings>(() => loadInitialSettings());

  // Persist settings and sync global window.glassControls (dashersw/liquid-glass-js compatibility)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }

    (window as unknown as Record<string, unknown>).glassControls = {
      edgeIntensity: settings.edgeIntensity,
      rimIntensity: settings.rimIntensity,
      baseIntensity: settings.baseIntensity,
      edgeDistance: settings.edgeDistance,
      rimDistance: settings.rimDistance,
      cornerBoost: settings.cornerBoost,
      rippleEffect: settings.rippleEffect,
      blurRadius: settings.blurRadius,
      tintOpacity: settings.tintOpacity
    };
  }, [settings]);

  const updateSettings = (partial: Partial<LiquidGlassSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      // If tweaking individual shader sliders, mark preset as 'custom' unless preset was explicitly passed
      if (
        !('preset' in partial) &&
        ('edgeIntensity' in partial ||
          'rimIntensity' in partial ||
          'baseIntensity' in partial ||
          'cornerBoost' in partial ||
          'rippleEffect' in partial ||
          'blurRadius' in partial ||
          'tintOpacity' in partial)
      ) {
        next.preset = 'custom';
      }
      return next;
    });
  };

  const applyPreset = (presetId: Exclude<LiquidGlassPresetId, 'custom'>) => {
    const presetConfig = LIQUID_GLASS_PRESETS[presetId];
    if (!presetConfig) return;
    setSettings((prev) => ({
      ...prev,
      mode: 'liquid-glass',
      preset: presetId,
      ...presetConfig.settings
    }));
  };

  const resetSettings = () => {
    setSettings(DEFAULT_LIQUID_GLASS_SETTINGS);
  };

  // Generate the procedural SDF displacement map only when refraction parameters change
  const displacementMapUrl = useMemo(() => {
    if (settings.mode !== 'liquid-glass') return '';
    return generateRefractionDisplacementMap(settings);
  }, [
    settings.mode,
    settings.edgeIntensity,
    settings.baseIntensity,
    settings.edgeDistance,
    settings.cornerBoost,
    settings.rippleEffect
  ]);

  // Calculate effective pixel scale for SVG feDisplacementMap
  const displacementScale = useMemo(() => {
    const raw =
      settings.edgeIntensity * 520 +
      settings.baseIntensity * 340 +
      settings.cornerBoost * 240 +
      settings.rippleEffect * 55;
    return Math.round(Math.max(0, Math.min(95, raw)));
  }, [
    settings.edgeIntensity,
    settings.baseIntensity,
    settings.cornerBoost,
    settings.rippleEffect
  ]);

  const isLiquidGlass = settings.mode === 'liquid-glass';

  // Helper to generate dashersw/liquid-glass-js surface styles for any UI element
  const getSurfaceStyle = useMemo(() => {
    return (options?: {
      tintHex?: string;
      customTintOpacity?: number;
      elevated?: boolean;
      isInteractiveActive?: boolean;
    }): React.CSSProperties => {
      const tintHex = options?.tintHex || '#8b5cf6';
      const elevated = options?.elevated ?? false;
      const isInteractiveActive = options?.isInteractiveActive ?? false;

      if (!isLiquidGlass) {
        return {
          backgroundColor: elevated ? '#121217' : '#0c0c10',
          borderColor: 'rgba(255, 255, 255, 0.12)',
          boxShadow: elevated
            ? '0 22px 50px -10px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
            : '0 10px 30px -8px rgba(0, 0, 0, 0.7)'
        };
      }

      // Calm, neutral frosted glass: no colored glow, no refraction warp.
      // tintHex is intentionally ignored so every surface reads the same.
      void tintHex;
      const tintAlpha =
        options?.customTintOpacity !== undefined
          ? options.customTintOpacity
          : settings.tintOpacity;

      const baseAlpha = elevated
        ? Math.min(0.92, 0.7 + tintAlpha * 0.25)
        : Math.min(0.85, 0.45 + tintAlpha * 0.35);

      const blur = Math.round(Math.max(12, settings.blurRadius * (elevated ? 2.2 : 1.6)));
      const filterChain = `blur(${blur}px) saturate(140%)`;

      return {
        backgroundImage:
          'linear-gradient(180deg, rgba(255, 255, 255, 0.055) 0%, rgba(255, 255, 255, 0.02) 100%)',
        backgroundColor: isInteractiveActive
          ? `rgba(44, 44, 48, ${baseAlpha.toFixed(3)})`
          : `rgba(22, 22, 24, ${baseAlpha.toFixed(3)})`,
        borderColor: 'rgba(255, 255, 255, 0.09)',
        backdropFilter: filterChain,
        WebkitBackdropFilter: filterChain,
        boxShadow: elevated
          ? 'inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 1px 2px rgba(0, 0, 0, 0.3), 0 24px 48px -16px rgba(0, 0, 0, 0.7)'
          : 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 1px 2px rgba(0, 0, 0, 0.25), 0 12px 32px -14px rgba(0, 0, 0, 0.6)'
      };
    };
  }, [isLiquidGlass, settings, displacementScale]);

  return (
    <LiquidGlassContext.Provider
      value={{
        settings,
        updateSettings,
        applyPreset,
        resetSettings,
        isLiquidGlass,
        getSurfaceStyle
      }}
    >
      {/* Hidden Global SVG Optical Refraction Filter (dashersw/liquid-glass-js SDF Lens Shader) */}
      {isLiquidGlass && displacementMapUrl && (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 w-0 h-0 overflow-hidden opacity-0"
          style={{ position: 'fixed', width: 0, height: 0 }}
        >
          <defs>
            <filter
              id="reftha-liquid-glass-filter"
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={displacementMapUrl}
                x="0%"
                y="0%"
                width="100%"
                height="100%"
                preserveAspectRatio="none"
                result="refractionNormals"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="refractionNormals"
                scale={displacementScale}
                xChannelSelector="R"
                yChannelSelector="G"
                result="refractedOutput"
              />
            </filter>
          </defs>
        </svg>
      )}
      {children}
    </LiquidGlassContext.Provider>
  );
};
