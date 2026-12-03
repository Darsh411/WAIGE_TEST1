import { describe, expect, it } from 'vitest';
import {
  buildChartDirect,
  buildChartPivot,
  buildTable,
  buildTablePivot,
  humanizeField,
} from '../src/services/artifacts.js';

const ytdRows = [
  { item: 'NET SALARY', month: 'April 2025', amount: '80000' },
  { item: 'NET SALARY', month: 'May 2025', amount: '82000' },
  { item: 'BASIC SALARY', month: 'April 2025', amount: '50000' },
  { item: 'NET SALARY', month: 'March 2025', amount: '79000' },
];

describe('buildChartPivot', () => {
  it('pivots long-format YTD to per-month series, chronologically', () => {
    const spec = buildChartPivot({
      rows: ytdRows,
      kind: 'line',
      title: 'Net Salary Trend',
      categoryField: 'month',
      seriesField: 'item',
      valueField: 'amount',
      seriesInclude: ['NET SALARY'],
    });

    expect(spec.type).toBe('chart');
    expect(spec.xKey).toBe('month');
    expect(spec.series.map((s) => s.key)).toEqual(['NET SALARY']);
    // sorted March -> April -> May, numbers coerced from strings
    expect(spec.data.map((d) => d.month)).toEqual(['March 2025', 'April 2025', 'May 2025']);
    expect(spec.data.map((d) => d['NET SALARY'])).toEqual([79000, 80000, 82000]);
  });
});

describe('buildTablePivot', () => {
  it('collapses long-format YTD into one row per item, month columns sorted', () => {
    const spec = buildTablePivot({
      rows: ytdRows,
      title: 'YTD',
      rowField: 'item',
      columnField: 'month',
      valueField: 'amount',
      rowLabel: 'Pay Head',
    });

    // columns: Pay Head + sorted months
    expect(spec.columns.map((c) => c.label)).toEqual([
      'Pay Head',
      'March 2025',
      'April 2025',
      'May 2025',
    ]);
    // one row per distinct item (no repeats)
    expect(spec.rows.map((r) => r.item)).toEqual(['NET SALARY', 'BASIC SALARY']);
    const net = spec.rows.find((r) => r.item === 'NET SALARY')!;
    expect(net['April 2025']).toBe(80000);
    expect(net['May 2025']).toBe(82000);
  });
});

describe('buildChartDirect', () => {
  it('builds a wide chart with coerced numeric series', () => {
    const spec = buildChartDirect({
      rows: [
        { paydesc: 'Basic', curmonth: '50000', prvemont: '48000' },
        { paydesc: 'HRA', curmonth: 30000, prvemont: 30000 },
      ],
      kind: 'bar',
      title: 'Variance',
      xField: 'paydesc',
      valueFields: [
        { field: 'prvemont', label: 'Previous' },
        { field: 'curmonth', label: 'Current' },
      ],
    });
    expect(spec.data[0]).toMatchObject({ paydesc: 'Basic', prvemont: 48000, curmonth: 50000 });
    expect(spec.series.map((s) => s.label)).toEqual(['Previous', 'Current']);
  });
});

describe('buildTable', () => {
  it('selects and labels columns, coercing values to string/number', () => {
    const spec = buildTable({
      rows: [{ leavedesc_actual: 'Earned Leave', balance: 14, lv_taken: 4 }],
      title: 'Leave Balance',
      columns: [
        { field: 'leavedesc_actual', label: 'Type' },
        { field: 'balance', label: 'Balance', align: 'right' },
      ],
    });
    expect(spec.columns.map((c) => c.label)).toEqual(['Type', 'Balance']);
    expect(spec.rows[0]).toEqual({ leavedesc_actual: 'Earned Leave', balance: 14 });
  });

  it('humanizes labels when the caller does not supply one', () => {
    const spec = buildTable({
      rows: [{ char_employeename: 'Mahesh', num_branchid: 3 }],
      title: 'Employee',
    });
    expect(spec.columns.map((c) => c.label)).toEqual(['Employeename', 'Branchid']);
  });

  it('transposes a single wide record into a Detail/Value list', () => {
    const spec = buildTable({
      rows: [
        {
          empid: 'VAGPG3001',
          name: 'Mahesh',
          email: 'VAGPG3001@gmail.com',
          dob: '1994-01-01',
          doj: '2025-04-01',
          department: 'Marketing',
          designation: 'Associate',
        },
      ],
      title: 'Your Profile Details',
      columns: [
        { field: 'empid', label: 'Employee ID' },
        { field: 'name', label: 'Name' },
        { field: 'email', label: 'Official Email' },
        { field: 'dob', label: 'Date of Birth' },
        { field: 'doj', label: 'Date of Joining' },
        { field: 'department', label: 'Department' },
        { field: 'designation', label: 'Designation' },
      ],
    });

    expect(spec.columns).toEqual([
      { key: 'field', label: 'Detail' },
      { key: 'value', label: 'Value' },
    ]);
    expect(spec.rows).toHaveLength(7);
    expect(spec.rows[0]).toEqual({ field: 'Employee ID', value: 'VAGPG3001' });
    expect(spec.rows[3]).toEqual({ field: 'Date of Birth', value: '1994-01-01' });
  });

  it('shows missing fields as blank when transposing — never dropped or filled', () => {
    const spec = buildTable({
      rows: [{ a: '1', b: '2', c: '', d: null, e: undefined, f: '6' }],
      title: 'Sparse',
    });
    expect(spec.rows).toEqual([
      { field: 'A', value: '1' },
      { field: 'B', value: '2' },
      { field: 'C', value: '' },
      { field: 'D', value: '' },
      { field: 'E', value: '' },
      { field: 'F', value: '6' },
    ]);
  });

  it('keeps a narrow single row as a normal table', () => {
    const spec = buildTable({
      rows: [{ item: 'NET SALARY', amount: 80000 }],
      title: 'Net',
    });
    expect(spec.columns.map((c) => c.key)).toEqual(['item', 'amount']);
    expect(spec.rows[0]).toEqual({ item: 'NET SALARY', amount: 80000 });
  });

  it('keeps a multi-row wide table as a normal table', () => {
    const spec = buildTable({
      rows: [
        { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 },
        { a: 7, b: 8, c: 9, d: 10, e: 11, f: 12 },
      ],
      title: 'Wide',
    });
    expect(spec.columns).toHaveLength(6);
    expect(spec.rows).toHaveLength(2);
  });
});

describe('no fabricated values', () => {
  it('leaves a pivot cell blank when the API had no value for it', () => {
    const spec = buildTablePivot({
      // BASIC SALARY has no April figure — that cell must be blank, not 0.
      rows: [
        { item: 'NET SALARY', month: 'March 2025', amount: '79000' },
        { item: 'NET SALARY', month: 'April 2025', amount: '80000' },
        { item: 'BASIC SALARY', month: 'March 2025', amount: '50000' },
      ],
      title: 'YTD',
      rowField: 'item',
      columnField: 'month',
      valueField: 'amount',
    });

    const basic = spec.rows.find((r) => r.item === 'BASIC SALARY')!;
    expect(basic['March 2025']).toBe(50000);
    expect(basic['April 2025']).toBe('');
  });

  it('plots a gap rather than zero for a chart point with no value', () => {
    const spec = buildChartDirect({
      rows: [
        { paydesc: 'Basic', curmonth: '50000', prvemont: '48000' },
        { paydesc: 'Bonus', curmonth: '10000' }, // no previous-month figure
      ],
      kind: 'bar',
      title: 'Variance',
      xField: 'paydesc',
      valueFields: [{ field: 'prvemont' }, { field: 'curmonth' }],
    });

    expect(spec.data[1]).toEqual({ paydesc: 'Bonus', prvemont: null, curmonth: 10000 });
  });

  it('keeps a genuine zero as zero', () => {
    const spec = buildChartDirect({
      rows: [{ paydesc: 'LOP', curmonth: 0 }],
      kind: 'bar',
      title: 'Variance',
      xField: 'paydesc',
      valueFields: [{ field: 'curmonth' }],
    });
    expect(spec.data[0].curmonth).toBe(0);
  });
});

describe('humanizeField', () => {
  it('strips API type prefixes and title-cases the rest', () => {
    expect(humanizeField('char_branch')).toBe('Branch');
    expect(humanizeField('num_branchid')).toBe('Branchid');
    expect(humanizeField('reqmonthyear_payperiod')).toBe('Payperiod');
    expect(humanizeField('holiday_desc')).toBe('Holiday Desc');
  });

  it('splits camelCase and expands known abbreviations', () => {
    expect(humanizeField('eventType')).toBe('Event Type');
    expect(humanizeField('dob')).toBe('Date of Birth');
    expect(humanizeField('emp_name')).toBe('Employee Name');
    expect(humanizeField('pan_no')).toBe('PAN No');
  });

  it('falls back to the original when nothing is left', () => {
    expect(humanizeField('char_')).toBe('char_');
  });
});
