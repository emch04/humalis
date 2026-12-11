/*
 * Revue 4.0.0, zone 11 : une FAUSSE bibliotheque de Windows, pour l'essai de l'ordre de recherche des DLL.
 * Le meme fichier est copie sous plusieurs noms (xinput1_4.dll, crypt32.dll...). S'il est charge par un
 * programme, il ecrit un fichier temoin dans C:\Users\Public\z11-temoins\<son nom>.txt, puis ne fait rien
 * d'autre : ses fonctions repondent comme une manette absente ou un chiffrement refuse.
 * Il n'appelle que kernel32.dll (une DLL connue de Windows, jamais remplacable par une copie).
 */
/* Sans wincrypt.h ni dpapi.h : leurs déclarations de CryptProtectData gêneraient les fausses ci-dessous. */
#define WIN32_LEAN_AND_MEAN
#define NOCRYPT
#include <windows.h>

static void temoin(HMODULE module)
{
    wchar_t nom[MAX_PATH], exe[MAX_PATH], chemin[MAX_PATH + 64];
    char texte[3 * MAX_PATH * 2 + 64];
    const wchar_t *court;
    DWORD ecrits, n;
    HANDLE f;

    if (!GetModuleFileNameW(module, nom, MAX_PATH)) return;
    if (!GetModuleFileNameW(NULL, exe, MAX_PATH)) exe[0] = 0;
    court = nom;
    for (const wchar_t *p = nom; *p; p++) if (*p == L'\\') court = p + 1;
    CreateDirectoryW(L"C:\\Users\\Public\\z11-temoins", NULL);
    lstrcpyW(chemin, L"C:\\Users\\Public\\z11-temoins\\");
    lstrcatW(chemin, court);
    lstrcatW(chemin, L".txt");
    f = CreateFileW(chemin, GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE) return;
    n = (DWORD)WideCharToMultiByte(CP_UTF8, 0, L"FAUSSE DLL CHARGEE : ", -1, texte, sizeof texte, NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, nom, -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, L"\r\npar le programme : ", -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, exe, -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    texte[n++] = '\r';
    texte[n++] = '\n';
    WriteFile(f, texte, n, &ecrits, NULL);
    CloseHandle(f);
}

BOOL WINAPI DllMain(HINSTANCE module, DWORD raison, LPVOID reserve)
{
    (void)reserve;
    if (raison == DLL_PROCESS_ATTACH) temoin(module);
    return TRUE;
}

/* xinput1_4.dll : aucune manette. */
__declspec(dllexport) DWORD WINAPI XInputGetState(DWORD joueur, void *etat) { (void)joueur; (void)etat; return ERROR_DEVICE_NOT_CONNECTED; }
__declspec(dllexport) DWORD WINAPI XInputSetState(DWORD joueur, void *vibration) { (void)joueur; (void)vibration; return ERROR_DEVICE_NOT_CONNECTED; }

/* crypt32.dll : le chiffrement est refuse (le coffre reste vide). */
__declspec(dllexport) BOOL WINAPI CryptProtectData(void *a, const wchar_t *b, void *c, void *d, void *e, DWORD f, void *g) { (void)a; (void)b; (void)c; (void)d; (void)e; (void)f; (void)g; SetLastError(ERROR_ACCESS_DENIED); return FALSE; }
__declspec(dllexport) BOOL WINAPI CryptUnprotectData(void *a, void *b, void *c, void *d, void *e, DWORD f, void *g) { (void)a; (void)b; (void)c; (void)d; (void)e; (void)f; (void)g; SetLastError(ERROR_ACCESS_DENIED); return FALSE; }
