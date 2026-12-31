// Data that a built page carries for its script, read from build/ (npm run build first).
import { readFileSync } from 'node:fs';

/** The JSON of the <script id="..."> element of a built page. */
export const embedded = (file, id) =>
  JSON.parse(
    readFileSync(file, 'utf8').match(
      new RegExp(`<script[^>]*id="${id}"[^>]*>(.*?)</script>`, 's'),
    )[1],
  );

/** What the map page works with: places, mapped legends and unmapped legends. */
export const builtMapData = () => embedded('build/karte/index.html', 'corpus-map-data');
