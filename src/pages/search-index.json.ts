// Full texts and searchable metadata of all tales (search-index.json). The list of texts loads
// it only when somebody searches.
import type { APIRoute } from 'astro';
import { legends, resolveLegend, sourceLabel, legendYear, catalogueName } from '../lib/data';
import { createSearchMetadata } from '../lib/search';

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify(
      legends.map((legend) => {
        const { collector, narrator, place, primarySources, secondarySources } =
          resolveLegend(legend);
        return {
          id: legend.id,
          lv: legend.text.lv ?? '',
          de: legend.text.de ?? '',
          metadata: createSearchMetadata(legend, [
            catalogueName(collector),
            catalogueName(narrator),
            place?.name,
            legendYear(legend),
            ...[...primarySources, ...secondarySources].flatMap(({ source, relation }) => [
              sourceLabel(source),
              source.code,
              relation.rawCitation,
            ]),
          ]),
        };
      }),
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    },
  );
