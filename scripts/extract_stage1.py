#!/usr/bin/env python3
"""Replace only two audited FinSight inline handlers with external references.

Usage: python scripts/extract_stage1.py source.html output.html
Fails closed when the inline script content differs from the audited upload.
"""
from pathlib import Path
import re
import sys
import hashlib

TARGETS = {
    'finsight-manual-cloud-refresh': ('modules/shared/manual-cloud-refresh.js', 1531, 'b95e7f622f0d45ecd0ae9b0a4e86fbf7ac3e7145'),
    'finsight-v15-sales-payment-filter': ('modules/accounting/sales-payment-filter.js', 3049, '89b0217bf278e2ea28605cef2100677fed0de86e'),
}

def migrate(input_path, output_path):
    source = Path(input_path).read_text(encoding='utf-8')
    result = source
    for sid, (path, length, digest) in TARGETS.items():
        pattern = rf'<script id="{re.escape(sid)}">(.*?)</script>'
        matches = list(re.finditer(pattern, result, flags=re.S))
        if len(matches) != 1:
            raise ValueError(f'Expected one inline {sid}, got {len(matches)}. No output written.')
        original = matches[0].group(1)
        if len(original) != length or hashlib.sha1(original.encode()).hexdigest() != digest:
            raise ValueError(f'{sid} differs from audited source. No output written.')
        replacement = f'<script id="{sid}" src="{path}"></script>'
        result = result[:matches[0].start()] + replacement + result[matches[0].end():]
    assert result.count('src="modules/shared/manual-cloud-refresh.js"') == 1
    assert result.count('src="modules/accounting/sales-payment-filter.js"') == 1
    Path(output_path).write_text(result, encoding='utf-8')
    print(f'Validated extraction: {len(source):,} -> {len(result):,} characters')

if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: python extract_stage1.py input.html output.html')
    migrate(sys.argv[1], sys.argv[2])
