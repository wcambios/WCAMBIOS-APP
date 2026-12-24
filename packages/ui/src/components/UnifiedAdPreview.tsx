import type { AdCampaign, AdCampaignFormat, DynamicAdsContext } from '@wcambios/domain';
import { RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { resolveAdAssetUrl, resolveAdRenderUrl, useBrandLogoUrl } from '../brandLogo.ts';
import { renderCompositionToBlob } from '../utils/compositeRenderer.ts';

const PREVIEW_DIMENSIONS: Record<AdCampaignFormat, { width: number; height: number; aspectClass: string }> = {
  '1:1': { width: 1080, height: 1080, aspectClass: 'aspect-square' },
  '16:9': { width: 1920, height: 1080, aspectClass: 'aspect-video' },
  '9:16': { width: 1080, height: 1920, aspectClass: 'aspect-[9/16]' },
};

interface UnifiedAdPreviewProps {
  campaign: AdCampaign;
  dynamicContext: DynamicAdsContext;
  apiBase: string;
  renderBlob?: (campaign: AdCampaign) => Promise<Blob>;
  contextSignature?: string;
  className?: string;
}

export function isKvAdRenderFresh(campaign: AdCampaign, dynamicContext: DynamicAdsContext): boolean {
  const renderTs = campaign.renderUpdatedAt || 0;
  if (renderTs <= 0) return false;
  const watermark = Math.max(
    dynamicContext.adsUpdatedAt || 0,
    dynamicContext.publishedAt || 0,
    campaign.updatedAt || 0,
  );
  return renderTs >= watermark;
}

/**
 * Muestra cada publicidad SIEMPRE como una sola imagen compuesta unificada:
 * - Si el render en KV está vigente respecto a tasas y campaña, carga ese PNG directo.
 * - De lo contrario, pre-renderiza en memoria un único PNG y mantiene spinner hasta completarlo
 *   (evitando textos sueltos sobre el fondo azul mientras cargan las imágenes).
 */
export function UnifiedAdPreview({
  campaign,
  dynamicContext,
  apiBase,
  renderBlob,
  contextSignature = '',
  className = '',
}: UnifiedAdPreviewProps) {
  const { src: brandSrc, handleError: handleBrandError } = useBrandLogoUrl();
  const [kvFailed, setKvFailed] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [imgSrc, setImgSrc] = useState<string>('');
  const [imgLoaded, setImgLoaded] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const activeSrcRef = useRef<string>('');
  const objectUrlRef = useRef<string>('');
  const renderBlobRef = useRef(renderBlob);
  const campaignRef = useRef(campaign);
  const dynamicContextRef = useRef(dynamicContext);
  renderBlobRef.current = renderBlob;
  campaignRef.current = campaign;
  dynamicContextRef.current = dynamicContext;

  const kvFresh = isKvAdRenderFresh(campaign, dynamicContext);
  const kvUrl = kvFresh && !kvFailed ? resolveAdRenderUrl(apiBase, campaign.id, campaign.renderUpdatedAt) : '';

  useEffect(() => {
    setKvFailed(false);
    setRenderError(false);
  }, [campaign.id, campaign.renderUpdatedAt, campaign.updatedAt, contextSignature]);

  useEffect(() => {
    if (kvUrl) {
      setRenderError(false);
      // Evita reiniciar imgLoaded cuando la URL no cambió (si React re-renderiza, onLoad no volvería a dispararse)
      if (activeSrcRef.current === kvUrl) {
        if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
          setImgLoaded(true);
        }
        return;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = '';
      }
      activeSrcRef.current = kvUrl;
      setImgLoaded(false);
      setImgSrc(kvUrl);
      return;
    }

    let cancelled = false;
    activeSrcRef.current = '';
    setRenderError(false);
    setImgLoaded(false);

    const runRender = async () => {
      try {
        const currentCampaign = campaignRef.current;
        const currentContext = dynamicContextRef.current;
        const dims = PREVIEW_DIMENSIONS[currentCampaign.format];
        const blob = renderBlobRef.current
          ? await renderBlobRef.current(currentCampaign)
          : await renderCompositionToBlob({
              width: dims.width,
              height: dims.height,
              bgColor: currentCampaign.bgColor,
              layers: currentCampaign.layers,
              resolveImageUrl: (assetKey, updatedAt) => resolveAdAssetUrl(apiBase, assetKey, updatedAt),
              dynamicContext: currentContext,
              mimeType: 'image/png',
              quality: 1,
            });
        if (cancelled) return;
        const nextObjectUrl = URL.createObjectURL(blob);
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }
        objectUrlRef.current = nextObjectUrl;
        activeSrcRef.current = nextObjectUrl;
        setImgSrc(nextObjectUrl);
      } catch {
        if (cancelled) return;
        setRenderError(true);
        setImgLoaded(true);
      }
    };

    void runRender();

    return () => {
      cancelled = true;
    };
  }, [
    kvUrl,
    campaign.id,
    campaign.updatedAt,
    campaign.renderUpdatedAt,
    campaign.format,
    campaign.bgColor,
    campaign.layers.length,
    apiBase,
    contextSignature,
    retryNonce,
  ]);

  // Si el navegador resolvió la imagen en caché antes de enlazar onLoad, ocultar spinner de inmediato
  useEffect(() => {
    if (!imgSrc || renderError) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, [imgSrc, renderError]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = '';
      }
    };
  }, []);

  const aspectClass = PREVIEW_DIMENSIONS[campaign.format].aspectClass;

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden bg-card-elevated select-none ${aspectClass} ${className}`}
    >
      {!imgLoaded && !renderError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-card-elevated">
          <div className="relative flex h-12 w-12 items-center justify-center">
            <div className="wc-spinner-ring absolute inset-0" />
            <img
              src={brandSrc}
              alt="WCAMBIOS"
              onError={handleBrandError}
              className="h-8 w-8 rounded object-contain"
            />
          </div>
        </div>
      )}

      {renderError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-card-elevated p-3 text-center">
          <span className="text-[11px] font-semibold text-muted">No se pudo cargar la publicidad</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setKvFailed(false);
              setRenderError(false);
              setRetryNonce((n) => n + 1);
            }}
            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded border border-control bg-button-secondary px-2.5 text-[11px] font-bold text-primary transition hover:bg-accent-soft hover:text-accent"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {imgSrc && !renderError && (
        <img
          ref={imgRef}
          src={imgSrc}
          alt={campaign.title}
          decoding="sync"
          draggable={false}
          onLoad={() => setImgLoaded(true)}
          onError={() => {
            if (kvUrl && !kvFailed) {
              activeSrcRef.current = '';
              setKvFailed(true);
            } else {
              setRenderError(true);
              setImgLoaded(true);
            }
          }}
          className={`h-full w-full object-contain transition-opacity duration-150 select-none ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
