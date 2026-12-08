# Asset manifest

| Shipped asset | Origin and treatment |
| --- | --- |
| Three hero WebPs | Original text-to-image renders made for Infer-IQ on August 9, 2026. Source reconstruction and clearance status appear below. |
| Five intelligence sculptures | Newly generated with the built-in ImageGen skill. Each agent has its own original studio sculpture. Approved 640px WebPs with 480px fallback portraits. Static portraits with no character animation. |
| Football cards and concealed backs | Original CSS framing, engraving, geometry and DOM labels. Public names identify factual subjects. No player photograph, generated likeness, club crest or third-party card template. |
| Football facts | 33 players and 36 clubs from CC0 Wikidata structured statements. Every card includes the source entity and revision. Original clue text derives from those facts. |
| Icon suite | New SVG derived from the existing hexagonal Infer-IQ mark, plus local 16px, 32px, 180px and 192px raster versions. |
| Typefaces | Manrope and Bodoni Moda from the existing Fontsource packages under their bundled SIL Open Font Licenses. |

The content importer records dates and historical associations. A league or ground can be historical. Citizenship is distinct from a national-team appearance. The build declares no official affiliation with a player or club. Third-party photographs, likeness permissions and trademarks would require separate clearance. [Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)

## Hero image provenance and public redistribution

The original August 9 project generation records map each football, cinema and music prompt to a local ImageGen PNG. All three calls used text prompts without supplied reference images. Resizing each master to 768px wide and encoding it with Sharp WebP quality 84 and smart subsampling reproduced every shipped byte. All three files first appeared in commit `cef32f5eeafd1861f910ca5f42d8398f7f86b3d5`. The owner approved public redistribution of all three generated hero images on December 8, 2026.

| Shipped file | Original ImageGen PNG | SHA-256 of original PNG |
| --- | --- | --- |
| [public/hero/football-card.webp](../public/hero/football-card.webp) | `exec-c50bd1e7-10a4-4481-a7ea-a3e2ead2d891.png` | `1a0214e9dd4f1c13f2ac6bb256d13b26e3dcfbba972bedffb3ed9d3489123306` |
| [public/hero/movies-card.webp](../public/hero/movies-card.webp) | `exec-5f17095a-c2fa-45c8-94d4-eef290d1c14c.png` | `2583692162a9c56a6e520447bf92f3bca788b4b5aa6811c3e86116272d6c8633` |
| [public/hero/music-card.webp](../public/hero/music-card.webp) | `exec-1ad32763-ed61-40a2-8ac3-f5136a2e7244.png` | `3b7c75a90dd3e3ae8d28b89ae94be0064dc5b028798568fc56f60ae81bf291f7` |

## Approved THE INFER 5 artwork

The review build presents five related studio sculptures with distinct silhouettes. VANTIQ aligns a glass aperture. RAZIQ compresses three ceramic fins into a wedge. NEXARI interlocks offset square links. VELIQ conceals a pale core between smoked plates. QUANTIQ suspends an amber weight in a branching brass frame. The comparison uses the actual dossier component in both themes. [Approval sheet](review/infer-5-comparison.webp)

The owner approved the five sculptural identities on December 7, 2026. The 640-pixel WebP images are the default wherever an agent appears. The original 480-pixel portraits remain available with the build setting `NEXT_PUBLIC_INFER_AGENT_ART=legacy`. The transparent 1,254-pixel masters, original QUANTIQ render, cleaned cutout and signature marks are preserved. [Masters and generation prompts](../design-references/infer-5/) · [Approved images](../public/agents/proposal/) · [Both themes](review/infer-5-comparison.webp)

The reference study considered how one set of material parameters can unify different objects and how a gallery can give each object space. No reference imagery was used as a production asset. [FIELD.IO, Scalable Storytelling](https://field.io/explorations/scalable-storytelling) · [Gran Vía Studio, De La Gallery](https://www.granviastudio.com/work/dela-gallery)
