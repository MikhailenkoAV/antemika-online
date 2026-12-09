import {isDeepStrictEqual as piSame} from 'node:util';
// Both snapshots have already passed archive verification. Retain all public grants.
// A current/archived flag may change. The published edition and terms must still exist.
function la150RollbackRights_(current, target) {
  function requireRecord(ok) {
    if (!ok) throw Error('ROLLBACK_LEGAL_HISTORY');
  }
  const docKey = d => JSON.stringify([d.id, d.revision, d.url, d.sha256]);
  const documents = new Set((target.legalDocuments || []).map(docKey));
  for (const doc of current.legalDocuments || []) requireRecord(documents.has(docKey(doc)));
  const targetGames = new Map((target.games || []).map(game => [game.slug, game]));
  for (const game of current.games || []) {
    const targetGrants = targetGames.get(game.slug)?.licenses || [];
    for (const grant of game.licenses || []) {
      requireRecord(targetGrants.some(prior => {
        const {document: oldDocument, ...oldTerms} = grant;
        const {document: priorDocument, ...priorTerms} = prior;
        return oldDocument && priorDocument && docKey(oldDocument) === docKey(priorDocument)
          && piSame(oldTerms, priorTerms);
      }));
    }
  }
}

export {la150RollbackRights_};
