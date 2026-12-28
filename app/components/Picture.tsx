import type { ComponentProps } from "react";
import type { Picture as PictureData } from "vite-imagetools";

/** The width of a section's figure: see .section-figure in global.css. */
export const FIGURE_SIZES = "(max-width: 800px) calc(100vw - 3rem), 32rem";

type ImgProps = Omit<
  ComponentProps<"img">,
  | "src"
  | "srcSet"
  | "sizes"
  | "width"
  | "height"
  | "alt"
  | "loading"
  | "decoding"
  | "fetchPriority"
>;

export type PictureProps = ImgProps & {
  /** An image imported with `?picture`, e.g. `import shot from "./shot.png?picture"`. */
  src: PictureData;
  /** The image to show in dark mode instead, at the same size. */
  dark?: PictureData;
  /** Describe the image, or `""` if it's purely decorative. */
  alt: string;
  /**
   * The width the image is shown at, so the browser can pick a file before
   * layout. Defaults to the full viewport width, up to the image's own width.
   */
  sizes?: string;
  /**
   * Load the image right away, at high priority. Use it for the largest image
   * above the fold (the LCP element), not for the rest.
   */
  priority?: boolean;
};

/**
 * An image in modern formats (AVIF, then WebP, then the fallback) at several
 * widths. It reserves its space with `width` and `height` so the page doesn't
 * shift while it loads, and loads lazily unless it has `priority`.
 */
export function Picture({
  src,
  dark,
  alt,
  sizes,
  priority = false,
  ...img
}: PictureProps) {
  const { w, h } = src.img;
  sizes ??= `(min-width: ${w}px) ${w}px, 100vw`;
  return (
    <picture>
      {dark &&
        Object.entries(dark.sources).map(([format, srcSet]) => (
          <source
            key={`dark-${format}`}
            media="(prefers-color-scheme: dark)"
            type={`image/${format}`}
            srcSet={srcSet}
            sizes={sizes}
          />
        ))}
      {Object.entries(src.sources).map(([format, srcSet]) => (
        <source
          key={format}
          type={`image/${format}`}
          srcSet={srcSet}
          sizes={sizes}
        />
      ))}
      <img
        {...img}
        src={src.img.src}
        alt={alt}
        width={w}
        height={h}
        loading={priority ? "eager" : "lazy"}
        // Not "async": a section would scroll into view with an empty frame.
        decoding={priority ? "sync" : undefined}
        fetchPriority={priority ? "high" : undefined}
      />
    </picture>
  );
}
