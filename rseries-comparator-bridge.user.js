// ==UserScript==
// @name         R-Series Report Comparator Bridge
// @namespace    http://tampermonkey.net/
// @version      5.0
// @description  Bridge script that fetches report data (totals + CSV rows) for the standalone HTML comparator tool
// @match        https://us.merchantos.com/*
// @match        https://*.merchantos.com/*
// @grant        GM_xmlhttpRequest
// @connect      us.merchantos.com
// @connect      *.merchantos.com
// ==/UserScript==

(function () {
    'use strict';

    const DEBUG = true;
    function log(...args) {
        if (DEBUG) console.log('[Comparator Bridge]', ...args);
    }

    // ─── Check if this is a comparator fetch request ─────────────────────────────
    const url = new URL(location.href);
    const isFetchRequest = url.searchParams.get('_comparator_fetch') === '1';
    const requestId = url.searchParams.get('_comparator_id');

    if (!isFetchRequest || !requestId) {
        return;
    }

    log('Fetch request detected, ID:', requestId);

    // ─── Report Type Definitions ─────────────────────────────────────────────────
    // Keyed by the urlName (name= parameter value)

    // Shared field maps to avoid repetition
    const FIELDS_TRANSACTIONS = {
        Subtotal: { id: 'totalSubtotal' },
        Discounts: { id: 'totalDiscounts' },
        'Fee Total': { id: 'item_fees' },
        Tax: { id: 'totalTax' },
        'Total Tax': { id: 'totalTotalTax' },
        'Total w/ Tax': { id: 'totalTotal' },
        Taxed: { id: 'totalTaxed' },
        'Not Taxed': { id: 'totalNotTaxed' },
        Cost: { id: 'totalCost' },
        Profit: { id: 'totalProfit' },
        Margin: { id: 'totalMargin' },
    };

    const FIELDS_INFO_PANEL = {
        Subtotal: { id: 'infoPannelTotalsSubtotalValue' },
        Discounts: { id: 'infoPannelTotalsDiscoundsValue' },
        'Fee Total': { id: 'item_fees' },
        'Subtotal w/ Discounts': { id: 'infoPannelTotalsSubtotalWithDiscountValue' },
        'Total w/ Tax': { id: 'infoPannelTotalsTotalValue' },
        'QTY Sold': { id: 'infoPannelTotalsQtyValue' },
        Taxed: { id: 'infoPannelTotalsTaxedValue' },
        'Not Taxed': { id: 'infoPannelTotalsNotTaxedValue' },
        Cost: { id: 'infoPannelTotalsCostValue' },
        Profit: { id: 'infoPannelTotalsProfitValue' },
        Margin: { id: 'infoPannelTotalsMarginValue' },
    };

    const FIELDS_INFO_PANEL_NO_TYPO = {
        Subtotal: { id: 'infoPannelTotalsSubtotalValue' },
        Discounts: { id: 'infoPannelTotalsDiscountsValue' },
        'Fee Total': { id: 'item_fees' },
        'Subtotal w/ Discounts': { id: 'infoPannelTotalsSubtotalWithDiscountValue' },
        'Total w/ Tax': { id: 'infoPannelTotalsTotalValue' },
        Taxed: { id: 'infoPannelTotalsTaxedValue' },
        'Not Taxed': { id: 'infoPannelTotalsNotTaxedValue' },
        Cost: { id: 'infoPannelTotalsCostValue' },
        Profit: { id: 'infoPannelTotalsProfitValue' },
        Margin: { id: 'infoPannelTotalsMarginValue' },
    };

    const REPORT_TYPES = {
        // ── Sales & Refunds ──
        'reports.sales.listings.transactions': {
            name: 'Sales Totals',
            key: 'transactions',
            idColumn: 'ID',
            fields: FIELDS_TRANSACTIONS,
        },
        'reports.sales.listings.transaction_line': {
            name: 'Sales Lines',
            key: 'transaction_line',
            idColumn: 'ID',
            fields: FIELDS_INFO_PANEL,
        },
        'reports.sales.listings.margin_per_line': {
            name: 'Margin Per Line',
            key: 'margin_per_line',
            idColumn: 'ID',
            fields: FIELDS_INFO_PANEL_NO_TYPO,
        },
        'reports.sales.listings.units_per_sale': {
            name: 'Units Per Sale',
            key: 'units_per_sale',
            idColumn: 'ID',
            fields: null,
        },
        'reports.sales.listings.voided_transactions': {
            name: 'Voided Transactions',
            key: 'voided_transactions',
            idColumn: 'ID',
            fields: null,
            tableSum: true,
        },
        'reports.sales.charts.sales': {
            name: 'Sales Over Time',
            key: 'sales_over_time',
            idColumn: 'Period',
            fields: null,
        },
        'reports.sales.charts.sales_category': {
            name: 'Sales by Category (Chart)',
            key: 'sales_category_chart',
            idColumn: 'Category',
            fields: null,
        },
        'reports.sales.charts.workorder_sales': {
            name: 'Workorder Sales',
            key: 'workorder_sales',
            idColumn: 'Period',
            fields: null,
        },

        // ── Other Transactions ──
        'reports.sales.listings.raw_transactions': {
            name: 'All Transactions',
            key: 'raw_transactions',
            idColumn: 'ID',
            fields: null,
        },
        'reports.sales.listings.deposits': {
            name: 'Deposits/Withdraws',
            key: 'deposits',
            idColumn: 'ID',
            fields: null,
        },

        // ── Reservations ──
        'reports.customers.listings.open_orders': {
            name: 'Open Orders (Customers)',
            key: 'open_orders',
            idColumn: 'Customer',
            fields: null,
        },
        'reports.customers.listings.transaction_line': {
            name: 'All Reservations',
            key: 'all_reservations',
            idColumn: 'ID',
            fields: null,
        },
        'reports.customers.listings.transaction_line&trans_type=is_layaway': {
            name: 'Layaways',
            key: 'layaways',
            idColumn: 'ID',
            fields: null,
        },
        'reports.customers.listings.transaction_line&trans_type=is_special_order': {
            name: 'Special Orders',
            key: 'special_orders',
            idColumn: 'ID',
            fields: null,
        },
        'reports.customers.listings.transaction_line&trans_type=is_workorder': {
            name: 'Workorders',
            key: 'workorders',
            idColumn: 'ID',
            fields: null,
        },

        // ── Registers ──
        'reports.register.listings.closing_counts': {
            name: 'Closing Counts',
            key: 'closing_counts',
            idColumn: 'ID',
            fields: null,
        },
        'reports.register.listings.adds_withdraws': {
            name: 'Adds/Payouts',
            key: 'adds_withdraws',
            idColumn: 'ID',
            fields: null,
        },

        // ── Payments ──
        'reports.register.listings.payments': {
            name: 'Payments Received',
            key: 'payments',
            idColumn: 'ID',
            fields: null,
        },
        'reports.register.listings.deleted_payments': {
            name: 'Deleted Payments',
            key: 'deleted_payments',
            idColumn: 'ID',
            fields: null,
        },
        'reports.register.listings.partial_payments': {
            name: 'Partial Payments',
            key: 'partial_payments',
            idColumn: 'ID',
            fields: null,
        },

        // ── Grouped Sales Totals ──
        'reports.sales.listings.item': {
            name: 'Sales by Item',
            key: 'sales_item',
            idColumn: 'Item',
            fields: null,
        },
        'reports.sales.listings.sales_category': {
            name: 'Sales by Category',
            key: 'sales_category',
            idColumn: 'Category',
            fields: null,
        },
        'reports.sales.listings.sales_brand': {
            name: 'Sales by Brand',
            key: 'sales_brand',
            idColumn: 'Brand',
            fields: null,
        },
        'reports.sales.listings.sales_tag': {
            name: 'Sales by Tag',
            key: 'sales_tag',
            idColumn: 'Tag',
            fields: null,
        },
        'reports.sales.listings.sales_vendor': {
            name: 'Sales by Vendor',
            key: 'sales_vendor',
            idColumn: 'Vendor',
            fields: null,
        },
        'reports.sales.listings.sales_discount': {
            name: 'Sales by Discount',
            key: 'sales_discount',
            idColumn: 'Discount',
            fields: null,
        },
        'reports.sales.listings.sales_class': {
            name: 'Sales by Tax Class',
            key: 'sales_class',
            idColumn: 'Class',
            fields: FIELDS_INFO_PANEL_NO_TYPO,
        },
        'reports.sales.listings.sales_tax': {
            name: 'Sales by Tax',
            key: 'sales_tax',
            idColumn: 'Tax',
            fields: null,
        },
        'reports.sales.listings.sales_price_rule': {
            name: 'Sales by Price Rule',
            key: 'sales_price_rule',
            idColumn: 'Price Rule',
            fields: null,
        },
        'reports.sales.listings.sales_customer': {
            name: 'Sales by Customer',
            key: 'sales_customer',
            idColumn: 'Customer',
            fields: null,
        },
        'reports.sales.listings.sales_customer_item': {
            name: 'Sales by Customer & Item',
            key: 'sales_customer_item',
            idColumn: 'Customer',
            fields: null,
        },
        'reports.sales.listings.sales_by_day': {
            name: 'Sales by Day',
            key: 'sales_by_day',
            idColumn: 'Date',
            fields: null,
        },
        'reports.sales.listings.sales_by_hour': {
            name: 'Sales by Hour',
            key: 'sales_by_hour',
            idColumn: 'Hour',
            fields: null,
        },
        'reports.sales.listings.sales_shop': {
            name: 'Sales by Location',
            key: 'sales_shop',
            idColumn: 'Location',
            fields: null,
        },
        'reports.sales.listings.sales_line_employee': {
            name: 'Sales by Employee',
            key: 'sales_line_employee',
            idColumn: 'Employee',
            fields: null,
        },

        // ── Inventory ──
        'reports.inventory.listings.assets': {
            name: 'Inventory Assets',
            key: 'inventory_assets',
            idColumn: 'Item',
            fields: null,
        },
        'reports.inventory.listings.received': {
            name: 'Inventory Received',
            key: 'inventory_received',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.returned': {
            name: 'Inventory Returned',
            key: 'inventory_returned',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.below_reorder': {
            name: 'Reorder List',
            key: 'below_reorder',
            idColumn: 'Item',
            fields: null,
        },
        'reports.inventory.listings.order_shipments': {
            name: 'Received Shipments',
            key: 'order_shipments',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.inventory_logs': {
            name: 'Inventory Movement Logs',
            key: 'inventory_logs',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.asset_category': {
            name: 'Assets by Category',
            key: 'asset_category',
            idColumn: 'Category',
            fields: null,
        },
        'reports.inventory.listings.asset_brand': {
            name: 'Assets by Brand',
            key: 'asset_brand',
            idColumn: 'Brand',
            fields: null,
        },
        'reports.inventory.listings.asset_shop': {
            name: 'Assets by Location',
            key: 'asset_shop',
            idColumn: 'Location',
            fields: null,
        },
        'reports.inventory_counts.listings.missed_items': {
            name: 'Missed Count Items',
            key: 'missed_items',
            idColumn: 'Item',
            fields: null,
        },
        'reports.inventory.listings.transfers_in_transit': {
            name: 'Transfers In Transit',
            key: 'transfers_in_transit',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.transfers_lost_in_transit': {
            name: 'Transfers Lost In Transit',
            key: 'transfers_lost_in_transit',
            idColumn: 'ID',
            fields: null,
        },
        'reports.inventory.listings.transfers_complete': {
            name: 'Transfers Complete',
            key: 'transfers_complete',
            idColumn: 'ID',
            fields: null,
        },

        // ── Accounting ──
        'reports.sales.listings.tax_audit_trail': {
            name: 'Tax Audit Trail',
            key: 'tax_audit_trail',
            idColumn: 'ID',
            fields: null,
        },

        // ── Employees ──
        'reports.employees.listings.employee_hours': {
            name: 'Employee Hours',
            key: 'employee_hours',
            idColumn: 'Employee',
            fields: null,
        },
        'admin.listings.employee_hours': {
            name: 'Clock Entries',
            key: 'clock_entries',
            idColumn: 'ID',
            fields: null,
        },
    };

    // ─── Utility Functions ───────────────────────────────────────────────────────

    function parseNumericValue(text) {
        if (!text || text.trim() === '' || text.trim() === 'N/A') return null;
        const cleaned = text.trim();
        if (cleaned.endsWith('%')) {
            const num = parseFloat(cleaned.replace(/[^0-9.\-]/g, ''));
            return { value: num, type: 'percent', raw: cleaned };
        }
        const numStr = cleaned.replace(/[^0-9.\-]/g, '');
        const num = parseFloat(numStr);
        if (isNaN(num)) return null;
        const isMoney = /[£$€]/.test(cleaned);
        return { value: num, type: isMoney ? 'money' : 'number', raw: cleaned };
    }

    function extractFieldsById(doc, fieldMap) {
        const result = {};
        for (const [label, config] of Object.entries(fieldMap)) {
            const el = doc.getElementById(config.id);
            if (el) {
                result[label] = parseNumericValue(el.textContent);
            }
        }
        return result;
    }

    function extractFieldsByLabel(doc) {
        const result = {};
        const rows = doc.querySelectorAll('.info_pannel_column tr');
        let currentSection = '';

        for (const row of rows) {
            const cells = row.querySelectorAll('td');
            if (cells.length === 1 || (cells.length === 2 && cells[0].getAttribute('colspan') === '2')) {
                const text = (cells[0] || cells[1]).textContent.trim();
                if (text && text !== '\u00a0' && text !== '') {
                    currentSection = text;
                }
                continue;
            }
            if (cells.length >= 2) {
                const labelCell = cells[0];
                const valueCell = cells[1];
                if (labelCell.classList.contains('label') && valueCell.classList.contains('info_field')) {
                    let fieldName = labelCell.textContent.trim();
                    if (currentSection && currentSection !== 'Totals') {
                        fieldName = currentSection + ' > ' + fieldName;
                    }
                    result[fieldName] = parseNumericValue(valueCell.textContent);
                }
            }
        }
        return result;
    }

    function extractVoidedTransactionsTotals(doc) {
        const result = {};
        let totalSum = 0;
        let count = 0;
        const rows = doc.querySelectorAll('tr[data-automation="rowVoidedTransactions"]');
        for (const row of rows) {
            const cells = row.querySelectorAll('td');
            for (const cell of cells) {
                if (cell.classList.contains('prettymoney')) {
                    const parsed = parseNumericValue(cell.textContent);
                    if (parsed) {
                        totalSum += parsed.value;
                        count++;
                    }
                    break;
                }
            }
        }
        if (count > 0) {
            result['Voided Total (Sum)'] = {
                value: Math.round(totalSum * 100) / 100,
                type: 'money',
                raw: '£' + (Math.round(totalSum * 100) / 100).toFixed(2),
            };
            result['Voided Count'] = { value: count, type: 'number', raw: count.toString() };
        }
        return result;
    }

    function extractReportData(doc, reportConfig) {
        if (reportConfig.fields) {
            return extractFieldsById(doc, reportConfig.fields);
        } else if (reportConfig.tableSum) {
            return extractVoidedTransactionsTotals(doc);
        } else {
            return extractFieldsByLabel(doc);
        }
    }

    // ─── CSV Parsing ─────────────────────────────────────────────────────────────

    function parseCSV(csvText) {
        const lines = csvText.split('\n');
        if (lines.length < 2) return { headers: [], rows: [] };

        const headers = parseCSVLine(lines[0]);
        const rows = [];
        
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) continue;
            
            const values = parseCSVLine(line);
            if (values.length === headers.length) {
                const row = {};
                headers.forEach((h, idx) => {
                    row[h] = values[idx];
                });
                rows.push(row);
            }
        }

        return { headers, rows };
    }

    function parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;
        
        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];
            
            if (inQuotes) {
                if (char === '"' && nextChar === '"') {
                    current += '"';
                    i++;
                } else if (char === '"') {
                    inQuotes = false;
                } else {
                    current += char;
                }
            } else {
                if (char === '"') {
                    inQuotes = true;
                } else if (char === ',') {
                    result.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
        }
        result.push(current.trim());
        
        return result;
    }

    function buildRowsById(parsedCSV, expectedIdColumn) {
        const rowsById = {};
        let actualIdColumn = expectedIdColumn;
        
        if (!parsedCSV.headers.includes(expectedIdColumn)) {
            const idPatterns = ['ID', 'Id', 'id', 'Sale ID', 'Transaction ID', 'Line ID'];
            for (const pattern of idPatterns) {
                if (parsedCSV.headers.includes(pattern)) {
                    actualIdColumn = pattern;
                    break;
                }
            }
        }
        
        for (const row of parsedCSV.rows) {
            const id = row[actualIdColumn];
            if (id) {
                rowsById[id] = row;
            }
        }
        
        return {
            idColumn: actualIdColumn,
            headers: parsedCSV.headers,
            rowsById,
            allIds: Object.keys(rowsById),
            rowCount: parsedCSV.rows.length,
            rawRows: parsedCSV.rows,
        };
    }

    // ─── Show Indicator ──────────────────────────────────────────────────────────
    
    function showIndicator(message, isError = false) {
        let indicator = document.getElementById('comparator-bridge-indicator');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.id = 'comparator-bridge-indicator';
            indicator.innerHTML = `
                <style>
                    #comparator-bridge-indicator {
                        position: fixed;
                        top: 10px;
                        right: 10px;
                        background: #6366f1;
                        color: white;
                        padding: 12px 20px;
                        border-radius: 8px;
                        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
                        font-size: 13px;
                        font-weight: 500;
                        z-index: 999999;
                        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                        display: flex;
                        align-items: center;
                        gap: 10px;
                    }
                    #comparator-bridge-indicator.error { background: #ef4444; }
                    #comparator-bridge-indicator.success { background: #10b981; }
                    #comparator-bridge-indicator .spinner {
                        width: 16px;
                        height: 16px;
                        border: 2px solid rgba(255,255,255,0.3);
                        border-top-color: white;
                        border-radius: 50%;
                        animation: cbi-spin 0.8s linear infinite;
                    }
                    @keyframes cbi-spin { to { transform: rotate(360deg); } }
                </style>
                <span class="content"></span>
            `;
            document.body.appendChild(indicator);
        }
        
        indicator.className = isError ? 'error' : '';
        indicator.querySelector('.content').innerHTML = message;
    }

    // ─── HTTP Fetch Helper ───────────────────────────────────────────────────────

    function fetchUrl(targetUrl) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: targetUrl,
                timeout: 60000,
                onload: function(response) {
                    if (response.status >= 200 && response.status < 400) {
                        resolve(response.responseText);
                    } else {
                        reject(new Error('HTTP ' + response.status));
                    }
                },
                onerror: function() {
                    reject(new Error('Network error'));
                },
                ontimeout: function() {
                    reject(new Error('Request timeout'));
                }
            });
        });
    }

    // ─── Main: Fetch Report HTML + CSV ───────────────────────────────────────────

    async function run() {
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('_comparator_fetch');
        cleanUrl.searchParams.delete('_comparator_id');
        
        const reportName = url.searchParams.get('name');
        const transType = url.searchParams.get('trans_type');

        // Try exact match first, then compound key with trans_type
        let reportConfig = REPORT_TYPES[reportName];
        if (!reportConfig && transType) {
            reportConfig = REPORT_TYPES[reportName + '&trans_type=' + transType];
        }

        // If not in our list, create a generic config
        if (!reportConfig) {
            log('Unknown report type, using generic extraction:', reportName);
            reportConfig = {
                name: reportName.split('.').pop().replace(/_/g, ' '),
                key: reportName,
                idColumn: 'ID',
                fields: null, // Will use label-based extraction
            };
        }

        showIndicator('<div class="spinner"></div> Fetching ' + reportConfig.name + '...');
        log('Fetching HTML:', cleanUrl.toString());

        try {
            // 1. Fetch HTML page for DOM totals
            const htmlResponse = await fetchUrl(cleanUrl.toString());
            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlResponse, 'text/html');
            
            const fields = extractReportData(doc, reportConfig);
            log('Extracted fields from DOM:', fields);

            // 2. Build CSV export URL and fetch it
            // Pattern: replace /? with /exports.php?
            const csvUrl = cleanUrl.toString().replace(
                /^(https:\/\/[^/]+)\/\?/,
                '$1/exports.php?'
            );
            
            showIndicator('<div class="spinner"></div> Fetching CSV data...');
            log('Fetching CSV:', csvUrl);

            let rowData = null;
            try {
                const csvResponse = await fetchUrl(csvUrl);
                const parsedCSV = parseCSV(csvResponse);
                rowData = buildRowsById(parsedCSV, reportConfig.idColumn);
                log('Parsed CSV rows:', rowData.rowCount, 'IDs:', rowData.allIds.length);
            } catch (csvErr) {
                log('CSV fetch failed (continuing with totals only):', csvErr.message);
            }

            if (Object.keys(fields).length === 0 && !rowData) {
                log('No fields extracted, HTML length:', htmlResponse.length);
                sendError('No data found in report');
                return;
            }

            const data = {
                success: true,
                requestId: requestId,
                reportType: reportConfig.key,
                reportName: reportConfig.name,
                fields: fields,
                rowData: rowData,
                metadata: {
                    startDate: url.searchParams.get('start_date') || '',
                    endDate: url.searchParams.get('end_date') || '',
                    shopId: url.searchParams.get('shop_id') || '',
                    registerId: url.searchParams.get('register_id') || '',
                },
                url: cleanUrl.toString(),
                timestamp: Date.now(),
            };

            sendData(data);

        } catch (err) {
            log('Error:', err);
            sendError(err.message);
        }
    }

    function sendData(data) {
        const rowInfo = data.rowData ? ` (${data.rowData.rowCount} rows)` : '';
        showIndicator('✓ ' + data.reportName + rowInfo);
        document.getElementById('comparator-bridge-indicator').classList.add('success');
        
        if (window.opener) {
            window.opener.postMessage({
                type: 'rseries-comparator-data',
                payload: data
            }, '*');
            log('Data sent via postMessage');
        } else {
            const key = 'comparator_result_' + requestId;
            localStorage.setItem(key, JSON.stringify(data));
        }

        setTimeout(() => {
            window.close();
        }, 800);
    }

    function sendError(message) {
        showIndicator('⚠ ' + message, true);
        
        const data = {
            error: message,
            requestId: requestId,
            url: location.href
        };

        if (window.opener) {
            window.opener.postMessage({
                type: 'rseries-comparator-data',
                payload: data
            }, '*');
        }

        setTimeout(() => {
            window.close();
        }, 2000);
    }

    // ─── Start ───────────────────────────────────────────────────────────────────
    
    if (document.body) {
        run();
    } else {
        document.addEventListener('DOMContentLoaded', run);
    }

})();
