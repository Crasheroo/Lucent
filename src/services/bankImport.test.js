import { describe, it, expect } from 'vitest'
import { redactNumbers } from './redact.js'
import { parseBank } from './bankParser.js'
import { namesForAi } from './aiCategorizer.js'

describe('usuwanie numerów z opisów', () => {
  it.each([
    ['Czynsz 61109010140000071219812874', 'Czynsz'],
    ['Czynsz 61 1090 1014 0000 0712 1981 2874 grudzień', 'Czynsz grudzień'],
    ['PL61109010140000071219812874 Czynsz', 'Czynsz'],
    ['Rent GB29 NWBK 6016 1331 9268 19', 'Rent'],
    ['SKLEP 4111XXXXXXXX1234', 'SKLEP'],
    ['SKLEP 4111 11** **** 1234', 'SKLEP'],
    ['SKLEP 4111 1111 1111 1111', 'SKLEP'],
    ['Zwrot +48 600 700 800', 'Zwrot'],
    ['Zwrot 600-700-800', 'Zwrot'],
    ['Składka 90010112345', 'Składka'],
    ['Zwrot jan.kowalski@example.com', 'Zwrot'],
    ['\u202eSklep\u0000', 'Sklep'],
  ])('%s', (input, output) => expect(redactNumbers(input)).toBe(output))

  it.each(['BIEDRONKA 1234 ŁÓDŹ', 'ŻABKA Z1234 K.1', 'Faktura 12/2026', 'Bilet 2026-12-10', 'MAX PREMIUM BURGERS', 'H&M 24', 'Czynsz 12.2026', 'Dopłata 1 234,56'])(
    'zostawia: %s', (text) => expect(redactNumbers(text)).toBe(text))
})

const MBANK = `#Numer rachunku;
12 1140 2004 0000 3002 0135 5387;
#Data operacji;#Opis operacji;#Rachunek;#Kategoria;#Kwota;
2026-12-10;ZORBEX KRAM  ZAKUP PRZY UŻYCIU KARTY 4111XXXXXXXX1234;eKonto;Bez kategorii;-54,20 PLN;
2026-12-11;Anna Nowak  PRZELEW ZEWNĘTRZNY WYCHODZĄCY 61109010140000071219812874;eKonto;Bez kategorii;-120,00 PLN;
2026-12-12;Czynsz 61109010140000071219812874;eKonto;Bez kategorii;-900,00 PLN;`

describe('import wyciągu', () => {
  it('mBank: bez numerów, do AI idą tylko zakupy', () => {
    const tx = parseBank(MBANK)
    expect(tx.map((t) => t.description)).toEqual(['ZORBEX KRAM', 'Anna Nowak', 'Czynsz'])
    expect(JSON.stringify(tx)).not.toMatch(/\d{9}/)
    expect(namesForAi(tx)).toEqual(['ZORBEX KRAM'])
  })

  it('mBank: tytuł z samym numerem konta daje nazwę odbiorcy', () => {
    const [tx] = parseBank(`#Data operacji;#Data księgowania;#Opis operacji;#Tytuł;#Nadawca/Odbiorca;#Numer konta;#Kwota;#Saldo
2026-12-12;2026-12-12;PRZELEW;61109010140000071219812874;Spółdzielnia;'61109010140000071219812874';-900,00;1 000,00`)
    expect(tx.description).toBe('Spółdzielnia')
    expect(tx.isPurchase).toBe(false)
  })

  it('inny bank: kolumna z numerem konta nie jest kwotą ani opisem', () => {
    const rows = ['Data;Rachunek;Opis;Kwota', ...[1, 2, 3].map((d) => `2026-12-0${d};61109010140000071219812874;Wypłata ${d};${d}00,00`)]
    const tx = parseBank(rows.join('\n'))
    expect(tx.map((t) => [t.description, t.amount])).toEqual([['Wypłata 1', 100], ['Wypłata 2', 200], ['Wypłata 3', 300]])
  })
})
