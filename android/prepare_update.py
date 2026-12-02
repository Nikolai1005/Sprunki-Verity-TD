#!/usr/bin/env python3
"""Prepare the Android update manifest after validating an official signed APK."""

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from tempfile import NamedTemporaryFile

PACKAGE = "io.github.nikolai1005.sprunkiveritytd"
RELEASE_CERT = "a4b52833a4948d7dc0b99321ddd0ebc593794116bd082388c00e16f2bab60155"
MAX_APK_BYTES = 32 * 1024 * 1024


def manifest(apk, tools):
    size = apk.stat().st_size
    if not 0 < size <= MAX_APK_BYTES:
        raise ValueError("The APK exceeds the updater's download limits.")
    report = subprocess.check_output(
        [tools / "apksigner", "verify", "--print-certs", apk], text=True
    )
    signers = re.findall(r"(?m)^Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9]{64})$", report)
    if [signer.lower() for signer in signers] != [RELEASE_CERT]:
        raise ValueError("The APK must be signed with the same certificate as the published Android release.")

    badging = subprocess.check_output([tools / "aapt2", "dump", "badging", apk], text=True)
    package = re.search(r"(?m)^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging)
    if not package or package[1] != PACKAGE:
        raise ValueError("Unexpected Android package.")

    version = package[3]
    numbers = re.fullmatch(r"([1-9]\d{0,2})\.(\d{1,3})(?:\.(\d{1,3}))?", version)
    if not numbers:
        raise ValueError("Unexpected version format.")
    major, minor, patch = (int(value or 0) for value in numbers.groups())
    version_code = major * 1_000_000 + minor * 1000 + patch
    if int(package[2]) != version_code or version_code < 1_084_002 or version_code > 2_100_000_000:
        raise ValueError("The Android version code does not match the update version.")

    with apk.open("rb") as asset:
        checksum = hashlib.file_digest(asset, "sha256").hexdigest()
    return {
        "versionCode": version_code,
        "versionName": version,
        "apk": f"Sprunki-Verity-TD-v{version}.apk",
        "sha256": checksum,
        "size": size,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--build-tools", type=Path, required=True, help="Android SDK build-tools directory")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        data = manifest(args.apk, args.build_tools)
        if args.apk.name != data["apk"]:
            raise ValueError(f"Name the signed APK {data['apk']} before publishing.")
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.out.parent, delete=False) as temporary:
            destination = Path(temporary.name)
            try:
                json.dump(data, temporary, ensure_ascii=False, indent=2)
                temporary.write("\n")
                temporary.flush()
                destination.replace(args.out)
            finally:
                destination.unlink(missing_ok=True)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
