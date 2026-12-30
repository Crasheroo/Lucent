import { describe, it, expect } from 'vitest'
import { guessCategory, merchantKey, buildMemory, suggestCategory, applyMemory, sameMerchant } from './merchants.js'

describe('słowa kluczowe', () => {
  it.each([
    ['ŻABKA Z1234 K.1 ŁÓDŹ', 'food'], ['JMP S.A. BIEDRONKA 4521', 'food'], ['Dino Polska S.A.', 'food'],
    ['MEDIA EXPERT ŁÓDŹ', 'shopping'], ['MEDIAMARKT', 'shopping'], ['x-kom.pl', 'shopping'], ['PEPCO 1234', 'shopping'],
    ['UBER *EATS HELP.UBER.COM', 'restaurants'], ['UBER *TRIP', 'transport'], ['BOLT.EU/O/2612', 'transport'],
    ['ORLEN STACJA NR 123', 'transport'], ['PKP Intercity', 'transport'], ['Apteka Gemini', 'health'], ['SUPERAPTEKI.PL', 'health'],
    ['SUPER-PHARM', 'health'], ['Allegro Smart!', 'subscriptions'], ['ALLEGRO SP. Z O.O.', 'shopping'], ['T-Mobile Polska', 'utilities'],
    ['PZU SA', 'utilities'], ['Zdrofit Łódź', 'fitness'], ['Siłownia', 'fitness'], ['HELIOS SA', 'entertainment'], ['H&M 0123', 'shopping'],
  ])('%s → %s', (text, category) => expect(guessCategory(text)).toBe(category))

  it.each(['Kamila Nowak', 'Magazyn Nowa Stolica', 'Pilot do bramy', 'Jan Kowalski', 'Przelew własny', 'Sparta Anna', 'Multimedia', 'Hebel Jan', 'Adam Nowakowski', 'Ewa Panek', 'Mila Kortowska'])(
    'nie zgaduje na siłę: %s', (text) => expect(guessCategory(text)).toBe('other'))
})

describe('pamięć kategorii', () => {
  const e = (id, description, category, extra = {}) => ({ id, description, category, amount: 1, date: '2026-12-01T11:00:00.000Z', ...extra })

  it('rozpoznaje ten sam sklep mimo numerów', () => {
    expect(merchantKey('ŻABKA Z1234 K.1 ŁÓDŹ')).toBe(merchantKey('Żabka Z987 Łódź'))
    expect(merchantKey('Firma Kowalski Sp. z o.o.')).toBe(merchantKey('FIRMA KOWALSKI'))
  })
  it('wybór ręczny wygrywa ze słowem kluczowym i z większością', () => {
    const memory = buildMemory([e('1', 'Orlen 12', 'transport'), e('2', 'Orlen 13', 'transport'), e('3', 'Orlen 14', 'food', { categoryChosenAt: 5 })])
    expect(suggestCategory('ORLEN 99', memory)).toBe('food')
  })
  it('ostatni wybór ręczny zastępuje poprzedni', () => {
    const memory = buildMemory([e('1', 'Kiosk', 'food', { categoryChosenAt: 9 }), e('2', 'Kiosk', 'shopping', { categoryChosenAt: 3 })])
    expect(suggestCategory('kiosk', memory)).toBe('food')
  })
  it('zwykła historia nie nadpisuje rozpoznanego sklepu', () => {
    const memory = buildMemory([e('1', 'Biedronka 1', 'shopping')])
    expect(suggestCategory('Biedronka 2', memory)).toBe('food')
  })
  it('w imporcie uzupełnia nieznane i nie rusza przychodów', () => {
    const memory = buildMemory([e('1', 'U Zosi', 'restaurants')])
    const { transactions, remembered } = applyMemory([
      { description: 'U ZOSI 22', category: 'other', isExpense: true },
      { description: 'U ZOSI 23', category: 'shopping', weakCategory: true, isExpense: true },
      { description: 'U ZOSI', category: 'other', isExpense: false },
    ], memory)
    expect(transactions.map((t) => t.category)).toEqual(['restaurants', 'restaurants', 'other'])
    expect(remembered).toBe(2)
  })
  it('pomija usunięte kategorie i czyta starą pamięć AI', () => {
    const memory = buildMemory([e('1', 'Abc', 'ai_stara')], new Set(['food']), { 'kiosk ruch 12': 'food' })
    expect(suggestCategory('Abc', memory)).toBe(null)
    expect(suggestCategory('KIOSK RUCH 7', memory)).toBe('food')
  })
  it('znajduje inne wydatki z tego sklepu', () => {
    const list = [e('1', 'Kiosk 1', 'food'), e('2', 'Kiosk 2', 'other'), e('3', 'Kiosk 3', 'food'), e('4', 'Inny', 'other')]
    expect(sameMerchant(list, list[0], 'food').map((x) => x.id)).toEqual(['2'])
  })
})
