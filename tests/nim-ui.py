"""NIM profile onboarding and assigned-session access using the local demo emulator."""
import os
from uuid import uuid4
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = 'http://127.0.0.1:8097'
OUTPUT = Path('.impeccable/review')
OUTPUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    options = {'headless': True}
    chrome = os.environ.get('CHROME_PATH', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
    if Path(chrome).exists():
        options['executable_path'] = chrome
    browser = playwright.chromium.launch(**options)
    practitioner = browser.new_page(viewport={'width': 390, 'height': 844})
    expect.set_options(timeout=30000)
    errors = []
    for page in [practitioner]:
        page.set_default_timeout(30000)
        page.on('pageerror', lambda error: errors.append(str(error)))

    def text(page, value):
        return page.get_by_text(value, exact=True).and_(page.locator(':visible'))

    def login(page, email):
        page.goto(BASE, wait_until='networkidle', timeout=120000)
        page.get_by_placeholder('nama@email.com').fill(email)
        page.get_by_placeholder('Kata sandi', exact=True).fill('test-pass-123')
        page.get_by_role('button', name='Masuk', exact=True).click()

    try:
        login(practitioner, 'caesar@example.test')
        practitioner.goto(f'{BASE}/profil', wait_until='domcontentloaded')
        expect(text(practitioner, 'Lengkapi NIM')).to_be_visible()
        practitioner.get_by_label('NIM', exact=True).fill('123456789')
        practitioner.get_by_role('button', name='Simpan NIM', exact=True).click()
        expect(text(practitioner, '123456789')).to_be_visible()
        expect(practitioner.get_by_role('button', name='Simpan NIM', exact=True)).to_have_count(0)
        practitioner.screenshot(path=str(OUTPUT / 'nim-profile-phone.png'), full_page=True)
        practitioner.goto(f'{BASE}/detail-sesi?id=legacy-session', wait_until='domcontentloaded')
        expect(practitioner.get_by_role('button', name='Isi Presensi', exact=True)).to_be_enabled()
        expect(text(practitioner, 'Penambangan Data')).to_be_visible()
        practitioner.reload(wait_until='domcontentloaded')
        expect(practitioner.get_by_role('button', name='Isi Presensi', exact=True)).to_be_enabled()
        practitioner.screenshot(path=str(OUTPUT / 'nim-assigned-session-phone.png'), full_page=True)
        new_account = browser.new_page(viewport={'width': 390, 'height': 844})
        new_account.on('pageerror', lambda error: errors.append(str(error)))
        new_account.goto(BASE, wait_until='networkidle')
        new_account.get_by_text('Daftar', exact=True).click()
        new_account.get_by_label('Nama Lengkap', exact=True).fill('Praktikan Baru')
        new_account.get_by_label('Email', exact=True).fill(f'nim-{uuid4().hex[:10]}@example.test')
        new_account.get_by_label('Kata sandi', exact=True).fill('test-pass-123')
        new_account.get_by_role('button', name='Daftar', exact=True).click()
        expect(new_account.get_by_text('NIM wajib diisi', exact=False)).to_be_visible()
        new_account.get_by_label('NIM', exact=True).fill('987654321')
        new_account.get_by_role('button', name='Daftar', exact=True).click()
        expect(text(new_account, '1 kelas terdaftar')).to_be_visible()
        new_account.goto(f'{BASE}/profil', wait_until='domcontentloaded')
        expect(text(new_account, '987654321')).to_be_visible()
        new_account.reload(wait_until='domcontentloaded')
        expect(text(new_account, '987654321')).to_be_visible()
        assert not errors, errors
        print('NIM_UI_OK: profile NIM onboarding, assigned session membership, and reload persistence')
    finally:
        if 'new_account' in locals():
            new_account.screenshot(path=str(OUTPUT / 'last-nim-registration.png'), full_page=True)
        practitioner.screenshot(path=str(OUTPUT / 'last-nim-practitioner.png'), full_page=True)
        browser.close()
