---
name: lobsterai-image-processing
description: Process existing images: erase watermarks or text, enhance quality, retouch portraits, restore old photos, and extract foregrounds as transparent PNGs.
official: true
version: 1.3.0
user-invocable: false
---

# Image Processing

When the user specifies an image and requests any of the following operations, call `lobsterai_image_generate`. Select one source image and one operation per call.

| User Intent | `imageOperation` | Behavior |
| --- | --- | --- |
| Erase | `erase` | Remove specified text, subtitles, logos, stamps, or labels. Describe the target and position in `prompt`. |
| Remove watermark | `erase` or `erase_watermark` | For CactusClaw or unbranded watermarks, match the fixed template first. For other explicit brands (such as WorkBuddy), edit the source image directly with `erase_watermark`. |
| Enhance | `enhance` | Improve sharpness, upscale, denoise, deblur, or brighten low-light areas. Pass dimensions within model limits if the user requests a specific output size. |
| Portrait retouch | `beauty` | Remove blemishes, refine skin tone, or adjust facial features as requested while preserving identity. |
| Photo restore | `restore` | Repair scratches, creases, mold spots, fading, damage, or missing regions. |
| Matting / cutout | `matting` | Extract the specified person, product, or foreground object and output a transparent PNG. Changing background colors or scenes requires further compositing. |

1. Use the attachment, local file, image URL, or previous output file specified by the user. If the user asks to remove the watermark on a newly generated CactusClaw image, treat it as removing the fixed CactusClaw watermark. If multiple marks exist and the target is ambiguous, ask the user to clarify first.
2. Set `action: "generate"`, `image`, `imageOperation`, and `n: 1`, and write the user's exact request into `prompt`. When removing a CactusClaw or unbranded watermark, add `eraseTarget: "lobsterai_watermark"` for `erase`. Example:

   ```json
   {"action":"generate","image":"./poster.png","imageOperation":"erase","eraseTarget":"lobsterai_watermark","prompt":"Remove the CactusClaw watermark in the bottom-right corner","n":1}
   ```

3. When removing the fixed CactusClaw watermark, the server processes the complete watermarked image directly using the fixed watermark template and alpha mask at zero credit cost. Use the saved local file if a URL has expired. Deliver the PNG once template matching succeeds. If matching fails due to cropping, scaling, or a different watermark style, the client automatically falls back to `erase_watermark` using the selected image-editing model and normal billing confirmation. Keep the input file and poll the returned task ID directly.
4. Model-based watermark removal, general `erase`, `enhance`, `beauty`, `restore`, and `matting` use the session's selected image-editing model and follow the standard cost-confirmation flow. Use `list` to inspect model capabilities (`matting` requires a model that supports `matting`). Submit each task once, poll with `status`, deliver the new image on success, and preserve the user's original file.
