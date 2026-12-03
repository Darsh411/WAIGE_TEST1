import { describe, expect, it } from 'vitest';
import { findHtmlDocument, htmlToTableSpec, looksLikeHtml } from '../src/services/html-table.js';

const payslipHtml = `<html><head><style>table{width:100%}</style></head><body>
<table>
  <tr><th>Pay Head</th><th>Amount</th></tr>
  <tr><td>BASIC SALARY</td><td>60,000</td></tr>
  <tr><td>HOUSE RENT ALLOWANCE</td><td>30,000</td></tr>
  <tr><td>NET PAY</td><td>1,26,527</td></tr>
</table></body></html>`;

describe('html-table', () => {
  it('detects HTML documents', () => {
    expect(looksLikeHtml(payslipHtml)).toBe(true);
    expect(looksLikeHtml('June 2026')).toBe(false);
    expect(looksLikeHtml(1234)).toBe(false);
  });

  it('finds an HTML field among rows', () => {
    expect(findHtmlDocument([{ get_employee_details_html: payslipHtml }])).toBe(payslipHtml);
    expect(findHtmlDocument([{ month: 'June 2026', net: 126527 }])).toBeUndefined();
  });

  it('parses an HTML table into a clean TableSpec', () => {
    const spec = htmlToTableSpec(payslipHtml, 'Payslip – June 2026')!;
    expect(spec.type).toBe('table');
    expect(spec.columns.map((c) => c.label)).toEqual(['Pay Head', 'Amount']);
    expect(spec.rows).toHaveLength(3);
    expect(spec.rows[0]).toEqual({ c0: 'BASIC SALARY', c1: '60,000' });
    expect(spec.rows[2]).toEqual({ c0: 'NET PAY', c1: '1,26,527' });
    // no raw tags anywhere
    expect(JSON.stringify(spec)).not.toContain('<');
  });

  it('returns null when there is no usable grid', () => {
    expect(htmlToTableSpec('<html><body><p>hello</p></body></html>', 'x')).toBeNull();
  });
});
