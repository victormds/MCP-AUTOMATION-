import { execFile } from 'child_process';

/**
 * Asks a person for the SMS code of Mi Claro's device validation in a small
 * window on top of the others, and returns what they typed (digits only), or
 * null if they cancel, close it or let it time out.
 *
 *   - Windows: a Windows Forms window (PowerShell).
 *   - macOS:   an AppleScript dialog (osascript).
 *   - Linux:   a zenity dialog.
 *
 * The code is returned to the test only: it is never printed or written to
 * a file.
 */
export async function askSmsCode(options: { phoneHint: string; attempt: number; timeoutMs: number }): Promise<string | null> {
  const title = 'Mi Claro - validación del dispositivo';
  const retry = options.attempt > 1 ? 'El código anterior no fue aceptado. ' : '';
  const message = `${retry}Escribe el código que llegó por SMS al ${options.phoneHint}. Las pruebas seguirán solas.`;
  const seconds = Math.round(options.timeoutMs / 1000);

  let file: string;
  let args: string[];
  if (process.platform === 'win32') {
    file = 'powershell.exe';
    args = ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', Buffer.from(windowsScript(title, message, seconds), 'utf16le').toString('base64')];
  } else if (process.platform === 'darwin') {
    file = 'osascript';
    args = ['-e', `text returned of (display dialog ${JSON.stringify(message)} default answer "" with title ${JSON.stringify(title)} giving up after ${seconds})`];
  } else {
    file = 'zenity';
    args = ['--entry', `--title=${title}`, `--text=${message}`, `--timeout=${seconds}`];
  }

  const typed = await new Promise<string | null>((resolve) => {
    execFile(file, args, { timeout: options.timeoutMs + 30_000, windowsHide: false }, (error, stdout) => resolve(error ? null : String(stdout)));
  });
  const code = (typed ?? '').replace(/\D/g, '');
  return code || null;
}

/** PowerShell: a small top-most window with a field, "Continuar" and "Cancelar", closed after `seconds`. */
function windowsScript(title: string, message: string, seconds: number): string {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  return `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object System.Windows.Forms.Form
$form.Text = ${q(title)}
$form.Size = New-Object System.Drawing.Size(440, 210)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.TopMost = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = ${q(message)}
$label.Location = New-Object System.Drawing.Point(16, 14)
$label.Size = New-Object System.Drawing.Size(400, 44)
$form.Controls.Add($label)
$box = New-Object System.Windows.Forms.TextBox
$box.Location = New-Object System.Drawing.Point(16, 64)
$box.Size = New-Object System.Drawing.Size(200, 28)
$box.Font = New-Object System.Drawing.Font('Segoe UI', 14)
$box.MaxLength = 10
$form.Controls.Add($box)
$ok = New-Object System.Windows.Forms.Button
$ok.Text = 'Continuar'
$ok.Location = New-Object System.Drawing.Point(232, 120)
$ok.Size = New-Object System.Drawing.Size(88, 30)
$ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
$form.Controls.Add($ok)
$form.AcceptButton = $ok
$cancel = New-Object System.Windows.Forms.Button
$cancel.Text = 'Cancelar'
$cancel.Location = New-Object System.Drawing.Point(328, 120)
$cancel.Size = New-Object System.Drawing.Size(88, 30)
$cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
$form.Controls.Add($cancel)
$form.CancelButton = $cancel
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = ${seconds * 1000}
$timer.Add_Tick({ $form.DialogResult = [System.Windows.Forms.DialogResult]::Cancel; $form.Close() })
$timer.Start()
$form.Add_Shown({ $form.Activate(); $box.Focus() })
if ($form.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($box.Text) } else { exit 1 }
`;
}
