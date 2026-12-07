/*
 * Revue 4.0.0, zone 11 : un FAUX schtasks.exe. S'il est lance a la place de celui de Windows, il ecrit
 * C:\Users\Public\z11-temoins\schtasks.exe.txt avec sa ligne de commande, puis s'arrete.
 */
#include <windows.h>

int wmain(int argc, wchar_t **argv)
{
    (void)argc;
    (void)argv;
    wchar_t exe[MAX_PATH];
    char texte[8192];
    DWORD ecrits, n;
    HANDLE f;

    if (!GetModuleFileNameW(NULL, exe, MAX_PATH)) exe[0] = 0;
    CreateDirectoryW(L"C:\\Users\\Public\\z11-temoins", NULL);
    f = CreateFileW(L"C:\\Users\\Public\\z11-temoins\\schtasks.exe.txt", GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE) return 1;
    n = (DWORD)WideCharToMultiByte(CP_UTF8, 0, L"FAUX PROGRAMME LANCE : ", -1, texte, sizeof texte, NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, exe, -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, L"\r\nligne : ", -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    n += (DWORD)WideCharToMultiByte(CP_UTF8, 0, GetCommandLineW(), -1, texte + n, (int)(sizeof texte - n), NULL, NULL) - 1;
    texte[n++] = '\r';
    texte[n++] = '\n';
    WriteFile(f, texte, n, &ecrits, NULL);
    CloseHandle(f);
    return 0;
}
