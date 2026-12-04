const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'winter-progress.js'), 'utf8');
const minute = 60_000;

function winterGame() {
  const profile = {bank: 710, gem: 12, own: {verity: 1}, cos: {own: {}}};
  const window = new EventTarget();
  let time = 0;
  const game = {
    window, document: new EventTarget(), navigator: {}, CustomEvent, M: profile,
    Date: class extends Date { static now() { return time; } },
    save: () => true
  };
  vm.runInNewContext(source, game);
  return {api: window.WinterProgress, profile, setTime: value => { time = value; }};
}

test('the opening cues lead directly into the holiday and replay ends with the season', () => {
  const {api} = winterGame();
  const {holiday, end} = api.schedule;
  const start = holiday - 30 * minute;
  const cases = [
    [start - 1, 'before', null, start],
    [start, 'live', 'welcome', start + 3 * minute],
    [start + 3 * minute, 'live', 'gifts', start + 12 * minute],
    [start + 12 * minute, 'live', 'cave', start + 25 * minute],
    [start + 25 * minute, 'live', 'finale', holiday],
    [holiday - 1, 'live', 'finale', holiday],
    [holiday, 'replay', null, end],
    [end - 1, 'replay', null, end],
    [end, 'closed', null, null]
  ];
  for (const [at, phase, cue, next] of cases) {
    const show = api.opening(at);
    assert.deepEqual([show.phase, show.cue, show.nextAt], [phase, cue, next]);
    assert.equal(show.startsAt, start);
    assert.equal(show.endsAt, holiday);
  }
  assert.equal(api.calendarChapter(holiday - 1), 'winter');
  assert.equal(api.calendarChapter(holiday), 'holiday');
});

test('a legacy profile can earn the existing title once across the live and replay windows', async () => {
  const {api, profile, setTime} = winterGame();
  const previous = structuredClone(profile);
  setTime(api.schedule.holiday - 31 * minute);
  assert.equal((await api.partyReward()).ok, false);
  assert.deepEqual(profile, previous);

  setTime(api.schedule.holiday - 10 * minute);
  assert.equal((await api.partyReward()).ok, false);
  assert.equal((await api.qualifyParty()).ok, true);
  assert.equal(profile.winter.personal['party-spark-ready'], true);
  assert.equal((await api.partyReward()).ok, true);
  assert.equal(profile.winter.personal['party-spark-ready'], undefined);
  assert.equal(profile.winter.titles['party-spark'], 'Искра праздника');
  const awarded = JSON.stringify(profile);
  setTime(api.schedule.holiday);
  assert.equal((await api.partyReward()).ok, false);
  assert.equal(JSON.stringify(profile), awarded);
  assert.deepEqual([profile.bank, profile.gem, Object.keys(profile.own)], [710, 12, ['verity']]);

  const late = winterGame();
  late.setTime(late.api.schedule.holiday + 2 * 24 * 60 * minute);
  assert.equal((await late.api.qualifyParty()).ok, true);
  assert.equal((await late.api.partyReward()).ok, true);
  const closed = winterGame();
  closed.setTime(closed.api.schedule.end);
  assert.equal((await closed.api.partyReward()).ok, false);
  assert.equal(closed.profile.winter, undefined);
});
