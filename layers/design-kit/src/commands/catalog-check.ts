import type { CatalogEntry } from '../catalog.ts';
import { type Command, loadCatalog, parseOptions, SHARED_HELP, sharedContext } from '../cli.ts';
import { daysBetween, type IsoDate } from '../date.ts';

const REVIEW_DAYS = 90;

type StaleEntry = Pick<CatalogEntry, 'name' | 'status' | 'lastReviewed'> & { daysSinceReview: number };

function staleEntries(catalog: readonly CatalogEntry[], today: IsoDate): StaleEntry[] {
  return catalog
    .filter((entry) => entry.status === 'adopted' || entry.status === 'trial')
    .map(({ name, status, lastReviewed }) => ({
      name,
      status,
      lastReviewed,
      daysSinceReview: daysBetween(lastReviewed, today),
    }))
    .filter((entry) => entry.daysSinceReview > REVIEW_DAYS);
}

function formatReport(catalogPath: string, entries: number, today: IsoDate, stale: readonly StaleEntry[]): string {
  const summary = `Catalog ${catalogPath}: ${entries} entries, valid.`;
  if (stale.length === 0) {
    return `${summary}\nNo adopted or trial entry was reviewed more than ${REVIEW_DAYS} days before ${today}.`;
  }
  return [
    summary,
    `Stale: ${stale.length} adopted or trial ${stale.length === 1 ? 'entry was' : 'entries were'} reviewed more than ${REVIEW_DAYS} days before ${today}:`,
    ...stale.map(
      (entry) => `  ${entry.name} (${entry.status}) last reviewed ${entry.lastReviewed}, ${entry.daysSinceReview} days ago`,
    ),
  ].join('\n');
}

export const catalogCheckCommand: Command = {
  name: 'catalog check',
  summary: 'Validate the Catalog and list stale adopted and trial entries',
  help: `Usage: design-kit catalog check [options]

Validate the Catalog: every entry needs a known kind and status, a purpose,
a link, a license note and a last_reviewed date. An invalid Catalog exits 1,
naming each bad line, entry and field.

Adopted and trial entries reviewed more than ${REVIEW_DAYS} days before today are
listed as stale. Stale entries are a report, not a failure: the check still
exits 0.

${SHARED_HELP}`,
  async run(args) {
    const context = sharedContext(parseOptions(args, {}));
    const catalog = await loadCatalog(context.catalogPath);
    const stale = staleEntries(catalog, context.today);
    console.log(
      context.json
        ? JSON.stringify({ catalog: context.catalogPath, today: context.today, entries: catalog.length, stale }, null, 2)
        : formatReport(context.catalogPath, catalog.length, context.today, stale),
    );
  },
};
