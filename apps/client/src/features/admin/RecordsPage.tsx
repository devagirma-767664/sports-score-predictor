import type { AdminGameRecord } from '@kickoff/shared';
import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import { orderGameRecordsLatestFirst } from './record-order';

const copy = {
  en: {
    kicker: 'Programme history', title: 'Completed game records',
    intro: 'Completed games are stored in a compact list, with the latest record always shown first.',
    search: 'Search teams, competition or winner', empty: 'No completed records match this search.',
    latestFirst: 'Latest first', game: 'Game', fixture: 'Fixture & result', gameDate: 'Game date',
    recorded: 'Recorded', participants: 'Participants', exact: 'Exact', winner: 'Successful participant',
    delivery: 'Delivery', banner: 'Open banner', sent: 'Telegram sent', noBanner: 'No banner', score: 'Final score',
  },
  am: {
    kicker: 'የፕሮግራሙ ታሪክ', title: 'የተጠናቀቁ ጨዋታዎች መዝገብ',
    intro: 'የተጠናቀቁ ጨዋታዎች በአጭር ዝርዝር ይቀመጣሉ፤ አዲሱ መዝገብ ሁልጊዜ ከላይ ይታያል።',
    search: 'ቡድን፣ ውድድር ወይም አሸናፊ ፈልግ', empty: 'ከፍለጋው ጋር የሚዛመድ መዝገብ የለም።',
    latestFirst: 'አዲሱ ቀድሞ', game: 'ጨዋታ', fixture: 'ተጋጣሚዎችና ውጤት', gameDate: 'የጨዋታው ቀን',
    recorded: 'የተመዘገበበት', participants: 'ተሳታፊዎች', exact: 'ትክክለኛ', winner: 'ትክክለኛ ገማች',
    delivery: 'መላኪያ', banner: 'ባነሩን ክፈት', sent: 'ወደ ቴሌግራም ተልኳል', noBanner: 'ባነር የለም', score: 'የመጨረሻ ውጤት',
  },
} as const;

export function RecordsPage({ records }: { records: AdminGameRecord[] }) {
  const { locale } = useI18n();
  const text = copy[locale];
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const ordered = orderGameRecordsLatestFirst(records);
    const query = search.trim().toLocaleLowerCase();
    if (!query) return ordered;
    return ordered.filter((record) => [
      record.title, record.titleAm, record.competitionName, record.competitionNameAm,
      record.homeTeam.name, record.homeTeam.nameAm, record.awayTeam.name, record.awayTeam.nameAm,
      ...record.winnerNames,
    ].some((value) => value?.toLocaleLowerCase().includes(query)));
  }, [records, search]);

  const dateFormatter = new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Addis_Ababa',
  });
  const numberFormatter = new Intl.NumberFormat(locale === 'am' ? 'am-ET' : 'en-GB');

  return <div className="admin-page-stack admin-records-page">
    <header className="admin-page-heading admin-page-heading--actions">
      <div><span className="admin-eyebrow">{text.kicker}</span><h1>{text.title}</h1><p>{text.intro}</p></div>
      <div className="admin-records-total"><strong>{numberFormatter.format(records.length)}</strong><span>{text.title}</span></div>
    </header>
    <div className="admin-records-toolbar">
      <label className="admin-search-field admin-records-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text.search} /></label>
      <span className="admin-records-order">↓ {text.latestFirst}</span>
    </div>
    {filtered.length === 0 ? <div className="admin-empty-state">{text.empty}</div> : null}
    {filtered.length > 0 ? <section className="admin-record-list" aria-label={text.title}>
      <table>
        <thead><tr>
          <th>{text.game}</th><th>{text.fixture}</th><th>{text.gameDate}</th><th>{text.participants}</th>
          <th>{text.exact}</th><th>{text.winner}</th><th>{text.delivery}</th>
        </tr></thead>
        <tbody>{filtered.map((record) => <tr key={record.gameId}>
          <td className="admin-record-game-cell">
            <span>{locale === 'am' ? record.competitionNameAm || record.competitionName : record.competitionName}</span>
            <strong>{locale === 'am' ? record.titleAm || record.title : record.title}</strong>
          </td>
          <td>
            <div className="admin-record-fixture">
              <Team record={record.homeTeam} locale={locale} />
              <div className="admin-record-score"><small>{text.score}</small><strong>{record.homeTeam.score} : {record.awayTeam.score}</strong></div>
              <Team record={record.awayTeam} locale={locale} />
            </div>
          </td>
          <td className="admin-record-date-cell">
            <strong>{dateFormatter.format(new Date(record.kickoffAt))}</strong>
            <span>{text.recorded}: {dateFormatter.format(new Date(record.archivedAt))}</span>
          </td>
          <td className="admin-record-number-cell"><strong>{numberFormatter.format(record.participantCount)}</strong></td>
          <td className="admin-record-number-cell"><strong>{numberFormatter.format(record.exactPredictionCount)}</strong></td>
          <td><div className="admin-record-winner-cell"><span>★</span><strong>{record.winnerNames.join(', ') || '—'}</strong></div></td>
          <td><div className="admin-record-delivery-cell"><span>✓ {text.sent}</span>{record.winnerBannerUrl ? <a href={record.winnerBannerUrl} target="_blank" rel="noreferrer">{text.banner} ↗</a> : <small>{text.noBanner}</small>}</div></td>
        </tr>)}</tbody>
      </table>
    </section> : null}
  </div>;
}

function Team({ record, locale }: { record: AdminGameRecord['homeTeam']; locale: 'en' | 'am' }) {
  const name = locale === 'am' ? record.nameAm || record.name : record.name;
  return <div className="admin-record-team-inline"><span>{record.crestUrl ? <img src={record.crestUrl} alt="" /> : name.slice(0, 2)}</span><strong>{name}</strong></div>;
}
