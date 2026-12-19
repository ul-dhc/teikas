import type { APIRoute, GetStaticPaths } from 'astro';
import { dailyBrowseRecords } from '../../lib/data';

// daily/<n>.json: the n-th tale of the "legend of the day" order, for the home page.
export const getStaticPaths = (() =>
  dailyBrowseRecords.map((record, index) => ({
    params: { index: String(index) },
    props: { record },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.record), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
