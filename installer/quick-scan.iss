; Quick Scan Windows installer (Inno Setup 6). Build with build-installer.ps1.
; AGPL-3.0-only, same as the application.

#ifndef AppVersion
  #error Pass /DAppVersion=x.y.z (build-installer.ps1 does this).
#endif
#ifndef SourceDir
  #error Pass /DSourceDir=<packaged app folder containing Quick Scan.exe>.
#endif
#ifndef OutputDirectory
  #define OutputDirectory "out"
#endif
#ifndef RepoUrl
  #define RepoUrl "https://github.com/stuartraymor/quick-scan"
#endif

#define AppName "Quick Scan"
#define AppExe "Quick Scan.exe"
#define Publisher "Quick Scan contributors"

[Setup]
; Never change AppId: it is how upgrades and the uninstaller find this product.
AppId={{7D1B6C58-3F0A-4E5B-9A4B-5C2E8A1D0F37}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#Publisher}
AppPublisherURL={#RepoUrl}
AppSupportURL={#RepoUrl}/issues
AppUpdatesURL={#RepoUrl}/releases
AppCopyright=ScanRuler (c) Stefan Hermann; Quick Scan modifications. AGPL-3.0-only.
VersionInfoVersion={#AppVersion}.0
VersionInfoProductName={#AppName}
VersionInfoProductVersion={#AppVersion}
VersionInfoCompany={#Publisher}
VersionInfoDescription={#AppName} Setup
VersionInfoCopyright=AGPL-3.0-only
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
Uninstallable=not VerificationCopy
CreateUninstallRegKey=not VerificationCopy
UninstallDisplayName={#AppName}
UninstallDisplayIcon={app}\{#AppExe}
SetupIconFile=..\public\favicon.ico
; Dark wizard to match the app (Inno Setup 6.6+). Art is rendered by art/render.cjs
; at 100/150/200/250% DPI so it stays sharp on high-DPI screens.
WizardStyle=modern dark includetitlebar
WizardImageFile=assets\wizard-164x314.png,assets\wizard-246x471.png,assets\wizard-328x628.png,assets\wizard-410x785.png
WizardSmallImageFile=assets\small-55.png,assets\small-83.png,assets\small-110.png,assets\small-138.png
WizardImageBackColor=#101317
DisableWelcomePage=no
DisableReadyPage=no
LicenseFile=..\LICENSE
InfoBeforeFile=notice.txt
OutputDir={#OutputDirectory}
OutputBaseFilename=Quick-Scan-Setup-{#AppVersion}
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Per-user install by default (no admin prompt); the wizard offers all-users.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
DisableProgramGroupPage=yes
; Leave open projects under user control during setup and removal.
CloseApplications=no
RestartApplications=no
MinVersion=10.0
#ifdef Sign
SignTool=qs
SignedUninstaller=yes
#endif

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Messages]
WelcomeLabel1=Welcome to Quick Scan
WelcomeLabel2=This will install Quick Scan {#AppVersion} on your computer.%n%nUse Quick Scan to fit primitives, align a scan, compare it with CAD and rebuild the part for STEP export. Geometry processing runs on your PC.
FinishedHeadingLabel=Quick Scan is ready
FinishedLabelNoIcons=Quick Scan {#AppVersion} has been installed on your computer.
FinishedLabel=Quick Scan {#AppVersion} has been installed. Open it from the Start menu or the shortcuts you selected.
ClickFinish=Click Finish to close Setup.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked
Name: "associate"; Description: "Open .scanruler project files with {#AppName}"; GroupDescription: "File associations:"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Excludes: "debug.log,chrome_debug.log"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ATTRIBUTION.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE-AGPL-3.0.txt"; Flags: ignoreversion
Source: "..\public\licenses\*.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion
Source: "..\public\fonts\OFL-*.txt"; DestDir: "{app}\licenses"; Flags: ignoreversion

[INI]
Filename: "{app}\Quick Scan source code.url"; Section: "InternetShortcut"; Key: "URL"; String: "{#RepoUrl}"

[Icons]
Name: "{autoprograms}\{#AppName}\{#AppName}"; Filename: "{app}\{#AppExe}"; Check: not VerificationCopy
Name: "{autoprograms}\{#AppName}\Source code and license"; Filename: "{app}\Quick Scan source code.url"; Check: not VerificationCopy
Name: "{autoprograms}\{#AppName}\Uninstall {#AppName}"; Filename: "{uninstallexe}"; Check: not VerificationCopy
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon; Check: not VerificationCopy

[Registry]
Root: HKA; Subkey: "Software\Classes\.scanruler"; ValueType: string; ValueName: ""; ValueData: "QuickScan.Project"; Flags: uninsdeletevalue; Tasks: associate; Check: not VerificationCopy
Root: HKA; Subkey: "Software\Classes\QuickScan.Project"; ValueType: string; ValueName: ""; ValueData: "Quick Scan project"; Flags: uninsdeletekey; Tasks: associate; Check: not VerificationCopy
Root: HKA; Subkey: "Software\Classes\QuickScan.Project\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: "{app}\{#AppExe},0"; Tasks: associate; Check: not VerificationCopy
Root: HKA; Subkey: "Software\Classes\QuickScan.Project\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" ""%1"""; Tasks: associate; Check: not VerificationCopy

[InstallDelete]
; Install over the previous version cleanly: the old program files go first.
Type: filesandordirs; Name: "{app}\resources"
Type: filesandordirs; Name: "{app}\locales"

[UninstallDelete]
Type: files; Name: "{app}\Quick Scan source code.url"

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#StringChange(AppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent; Check: not VerificationCopy
; An in-app update runs Setup silently with /RELAUNCH: open Quick Scan again afterwards.
Filename: "{app}\{#AppExe}"; Flags: nowait; Check: IsRelaunch and not VerificationCopy

[Code]
// A disposable installation lets release QA exercise the actual Setup payload
// while the user's registered version remains available for the Update button.
function VerificationCopy(): Boolean;
begin
  Result := ExpandConstant('{param:QuickScanVerify|0}') = '1';
end;

// Windows denies write access to an executable while its image is running.
// Check the chosen installation only. Opening an existing handle writes no bytes.
function OpenExistingForWrite(FileName: String; Access, Share, Security,
  Disposition, Flags: LongWord; Template: THandle): THandle;
  external 'CreateFileW@kernel32.dll stdcall';
function CloseFileHandle(Handle: THandle): Boolean;
  external 'CloseHandle@kernel32.dll stdcall';

function InstalledImageInUse(): Boolean;
var
  FileName: String;
  Handle: THandle;
begin
  FileName := ExpandConstant('{app}\{#AppExe}');
  Result := False;
  if not FileExists(FileName) then exit;
  Handle := OpenExistingForWrite(FileName, $40000000, 7, 0, 3, 0, 0);
  Result := Handle = THandle(-1);
  if not Result then CloseFileHandle(Handle);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Attempt: Integer;
begin
  Result := '';
  if VerificationCopy() then
  begin
    if (Pos('quickscan-verify-', Lowercase(ExtractFileName(ExpandConstant('{app}')))) <> 1) or
       DirExists(ExpandConstant('{app}')) then
      Result := 'Verification requires a new directory named quickscan-verify-*.'; 
    exit;
  end;
  // An in-app update starts Setup as the previous process is exiting.
  if Pos('/RELAUNCH', Uppercase(GetCmdTail)) > 0 then
    for Attempt := 1 to 16 do
    begin
      if not InstalledImageInUse() then exit;
      Sleep(250);
    end;
  if InstalledImageInUse() then
    Result := 'Setup cannot replace Quick Scan.exe. Save and close Quick Scan, check write access to the installation folder, then retry.';
end;

function InitializeUninstall(): Boolean;
begin
  Result := not InstalledImageInUse();
  if not Result then
    SuppressibleMsgBox('Save and close Quick Scan before uninstalling. The installation must be writable.', mbInformation, MB_OK, IDOK);
end;

function IsRelaunch(): Boolean;
begin
  Result := Pos('/RELAUNCH', Uppercase(GetCmdTail)) > 0;
end;
