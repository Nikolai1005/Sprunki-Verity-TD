(() => {
  'use strict';

  const MINUTE = 60_000;
  const startsAt = Date.parse('2026-12-05T20:00:00+03:00');
  const shopAt = startsAt + 20 * MINUTE;
  const endsAt = shopAt + 10 * MINUTE;
  const deliveryPay = [24, 32, 40];
  const basePay = 36;
  const rainPay = 4;
  const rainLimit = 3;
  const shop = [
    {key:'gingerbreadity', name:'Gingerbreadity', price:56,
      description:'Бросает в Шумов пряники, которые взрываются и задевают соседние цели.'},
    {key:'santafarmity', name:'SantaFarmity', price:76,
      description:'В конце волны приносит монеты раунда. Каждую четвёртую волну выдаёт надбавку.'}
  ];

  function windowAt(now = Date.now()) {
    const phase = now < startsAt ? 'before' : now < shopAt ? 'mission' : now < endsAt ? 'shop' : 'closed';
    return {phase, startsAt, shopAt, endsAt, now};
  }

  function count(n, max) {
    return Number.isInteger(n) ? Math.min(max, Math.max(0, n)) : 0;
  }

  function summary(event = {}, collection = {}) {
    const delivered = count(event.delivered, deliveryPay.length);
    const cleared = Math.max(delivered, count(event.cleared, Math.min(3, delivered + 1)));
    const baseWon = delivered === 3 && event.baseWon === true;
    const catches = Array.isArray(event.catches) ? [...new Set(event.catches.filter(id => typeof id === 'string'))].slice(0,rainLimit) : [];
    const earned = deliveryPay.slice(0, delivered).reduce((a,b) => a+b, 0) +
      (baseWon ? basePay : 0) + catches.length * rainPay;
    const bought = shop.filter(item => event.bought?.[item.key] === true);
    return {
      delivered, cleared, baseWon, catches, earned,
      balance: Math.max(0, earned - bought.reduce((total,item) => total + item.price, 0)),
      lights: delivered - count(event.usedLights, delivered),
      owned: shop.filter(item => collection[item.key] || bought.includes(item)).map(item => item.key)
    };
  }

  const fail = message => ({ok:false,message});
  const success = message => ({ok:true,message});

  function session(rehearse = false, startAtShop = false) {
    const initial = windowAt();
    const shopPreview = rehearse && startAtShop;
    const practiceStart = shopPreview ? initial.shopAt : initial.startsAt;
    let offset = rehearse ? practiceStart - initial.now : 0;
    const training = shopPreview ? {delivered:deliveryPay.length, baseWon:true} : {};
    const practiceCollection = {};
    const clock = () => windowAt(Date.now() + offset);
    const state = () => rehearse ? summary(training, practiceCollection) : summary(M.winter?.lantern, M.own);

    const change = mutate => {
      const apply = (record, collection) => {
        const {phase} = clock();
        if (phase !== 'mission' && phase !== 'shop') return fail('Время зачистки закончилось или ещё не наступило.');
        return mutate(record, summary(record, collection), collection, phase);
      };
      return rehearse ? Promise.resolve(apply(training, practiceCollection)) : window.WinterProgress.changeLantern(apply);
    };

    return {
      rehearse, shop, window:clock, state,
      win(house) {
        return change((record, progress) => {
          if (house === 3 && progress.delivered === 3 && !progress.baseWon) {
            record.baseWon = true;
            return success('База освобождена! +' + basePay + ' пряников.');
          }
          if (!Number.isInteger(house) || house < 0 || house >= 3 || house !== progress.cleared || house !== progress.delivered)
            return fail('Проверь, какой дом ещё нужно освободить.');
          record.cleared = house + 1;
          return success('Дом свободен. Положи подарок под ёлку.');
        });
      },
      deliver(house) {
        return change((record, progress) => {
          if (house !== progress.delivered || progress.cleared !== house + 1) return fail('Здесь сейчас нельзя вручить подарок.');
          record.delivered = house + 1;
          return success('Подарок под ёлкой! +' + deliveryPay[house] + ' пряников и 1 огонь саней.');
        });
      },
      useLight(stillHurt) {
        return change((record, progress) => {
          if (stillHurt && !stillHurt()) return fail('Отряд вернулся к саням или здоровье уже восстановлено.');
          if (!progress.lights) return fail('Огни саней закончились.');
          record.usedLights = progress.delivered - progress.lights + 1;
          return success('Огонь саней согрел хранителя.');
        });
      },
      rain(id) {
        return change((record, progress) => {
          if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return fail('Дождь закончился.');
          if (!rehearse) {
            const drop = window.LanternOnline?.rainCurrent();
            if (!drop || drop.id !== id || drop.expiresAt <= Date.now()) return fail('Дождь закончился.');
          }
          if (progress.catches.includes(id)) return fail('Пряник этого дождя уже пойман.');
          if (progress.catches.length >= rainLimit) return fail('Ты уже получил три награды за дождь.');
          record.catches = [...progress.catches, id];
          return success('Пойман пряник! +' + rainPay + ' в кошелёк.');
        });
      },
      buy(key) {
        return change((record, progress, collection, phase) => {
          if (phase !== 'shop') return fail('Лавка откроется в последние десять минут.');
          const item = shop.find(entry => entry.key === key);
          if (!item || !TY[key]) return fail('Товар недоступен.');
          if (progress.owned.includes(key)) return fail('Этот Верити уже получен.');
          if (progress.balance < item.price) return fail('Не хватает ' + (item.price - progress.balance) + ' пряников.');
          record.bought = {...record.bought, [key]:true};
          collection[key] = 1;
          return success(item.name + (rehearse ? ' получен в репетиции.' : ' теперь в твоей коллекции!'));
        });
      },
      nextShop() {
        if (!rehearse || clock().phase !== 'mission') return false;
        offset = initial.shopAt - Date.now();
        return true;
      }
    };
  }

  const practiceAvailable = window.WinterProgress.preview || new URLSearchParams(location.search).get('lantern') === 'rehearsal';
  window.LanternLedger = {session, windowAt, deliveryPay, basePay, rainPay, rainLimit, practiceAvailable};
})();
