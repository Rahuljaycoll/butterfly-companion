param(
  [int]$IntervalMs = 350
)

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class AudioMeter {
  private static readonly Guid CLSID_MMDeviceEnumerator = new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E");
  private static readonly Guid IID_IMMDeviceEnumerator   = new Guid("A95664D2-9614-4F35-A746-DE8DB63617E6");
  private static readonly Guid IID_IAudioMeterInformation = new Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064");

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  }

  [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IAudioMeterInformation {
    int GetPeakValue(out float pfPeak);
  }

  private static IAudioMeterInformation _meter = null;

  private static bool Init() {
    try {
      Type t = Type.GetTypeFromCLSID(CLSID_MMDeviceEnumerator);
      if (t == null) return false;
      var enumerator = (IMMDeviceEnumerator)Activator.CreateInstance(t);
      IMMDevice device;
      int hr = enumerator.GetDefaultAudioEndpoint(0, 1, out device);
      if (hr != 0 || device == null) return false;
      Guid iid = IID_IAudioMeterInformation;
      object obj;
      hr = device.Activate(ref iid, 23, IntPtr.Zero, out obj);
      if (hr != 0 || obj == null) return false;
      _meter = (IAudioMeterInformation)obj;
      return true;
    } catch {
      _meter = null;
      return false;
    }
  }

  public static float GetPeak() {
    try {
      if (_meter == null && !Init()) return 0f;
      float peak = 0f;
      int hr = _meter.GetPeakValue(out peak);
      if (hr != 0) {
        _meter = null;
        return 0f;
      }
      if (float.IsNaN(peak) || float.IsInfinity(peak)) return 0f;
      return Math.Max(0f, Math.Min(1f, peak));
    } catch {
      _meter = null;
      return 0f;
    }
  }
}
"@

$isPlaying = $false
$activeTicks = 0
$silentTicks = 0
$smoothLevel = 0.0

while ($true) {
  $peak = [AudioMeter]::GetPeak()
  $smoothLevel = $smoothLevel * 0.55 + $peak * 0.45

  if ($peak -gt 0.015) {
    $activeTicks += 1
    $silentTicks = 0
    if (-not $isPlaying -and $activeTicks -ge 2) {
      $isPlaying = $true
    }
  } else {
    $activeTicks = 0
    $silentTicks += 1
    if ($isPlaying -and $silentTicks -ge 9) {
      $isPlaying = $false
    }
  }

  $lvl = [math]::Round($smoothLevel, 3)
  $flag = if ($isPlaying) { "true" } else { "false" }
  [Console]::Out.WriteLine("{`"playing`":$flag,`"level`":$lvl}")
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds $IntervalMs
}
