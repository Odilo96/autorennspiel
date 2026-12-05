"""Read a paired Wii Balance Board via HID and send calibrated kg over local UDP.
Requires: python -m pip install hidapi
No Bluetooth pairing or system configuration is performed by this script.
"""
import json
import socket
import struct
import time
import sys


def kg(raw, zero, middle, high):
    if not zero < middle < high:
        raise ValueError('Ungueltige Werkskalibrierung')
    if raw < middle:
        return max(0.0, 17.0 * (raw - zero) / (middle - zero))
    return max(0.0, 17.0 + 17.0 * (raw - middle) / (high - middle))


def send(device, report, data):
    packet = [report] + list(data)
    device.write(packet + [0] * (22 - len(packet)))


def write_memory(device, address, value):
    send(device, 0x16, list(address.to_bytes(4, 'big')) + [1, value])
    time.sleep(0.1)


def read_memory(device, address, size):
    send(device, 0x17, list(address.to_bytes(4, 'big')) + list(size.to_bytes(2, 'big')))
    output = bytearray(size)
    seen = set()
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        report = device.read(64, 250)
        if len(report) < 7 or report[0] != 0x21:
            continue
        if report[3] & 15:
            raise RuntimeError('Board meldet einen Fehler beim Lesen des Speichers.')
        n = (report[3] >> 4) + 1
        offset = ((report[4] << 8) | report[5]) - (address & 0xFFFF)
        for i, value in enumerate(report[6:6+n]):
            index = offset + i
            if 0 <= index < size:
                output[index] = value
                seen.add(index)
        if len(seen) == size:
            return bytes(output)
    raise RuntimeError('Keine Kalibrierungsantwort. Board neu verbinden und erneut versuchen.')


def main():
    try:
        import hid
    except ImportError:
        sys.exit('Bitte zuerst ausfuehren: python -m pip install -r hardware/requirements.txt')
    devices = [d for d in hid.enumerate(0x057E, 0x0306)
               if 'CNT' not in (d.get('product_string') or '')]
    if not devices:
        sys.exit('Kein gekoppeltes Wii Balance Board als HID gefunden. Bluetooth-Verbindung pruefen.')
    device = hid.device()
    udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        device.open_path(devices[0]['path'])
        send(device, 0x15, [0])
        write_memory(device, 0x04A400F0, 0x55)
        write_memory(device, 0x04A400FB, 0x00)
        identity = read_memory(device, 0x04A400FA, 6)
        if identity[-2:] != b'\x04\x02':
            raise RuntimeError('Das HID-Geraet ist kein Wii Balance Board. Keine Daten gesendet.')
        raw_calibration = read_memory(device, 0x04A40024, 24)
        values = struct.unpack('>12H', raw_calibration)
        calibration = [(values[i], values[i+4], values[i+8]) for i in range(4)]
        for c in calibration:
            kg(c[0], *c)
        send(device, 0x11, [0x10])
        send(device, 0x12, [0x04, 0x32])
        print('Board verbunden. Sensoren in kg -> 127.0.0.1:41234. Beenden mit Strg+C.')
        print('Im Spiel aufsteigen, neutral stehen und NEUTRALSTELLUNG KALIBRIEREN waehlen.')
        last_status = time.monotonic()
        last_data = last_status
        while True:
            report = device.read(64, 250)
            now = time.monotonic()
            if now - last_status > 5:
                send(device, 0x15, [0])
                last_status = now
            if now - last_data > 8:
                raise RuntimeError('Board-Verbindung unterbrochen. Bitte neu verbinden.')
            if len(report) < 11 or report[0] not in (0x32, 0x34):
                continue
            raw = struct.unpack('>4H', bytes(report[3:11]))
            tr, br, tl, bl = [kg(v, *c) for v, c in zip(raw, calibration)]
            data = {'tl': tl, 'tr': tr, 'bl': bl, 'br': br}
            udp.sendto(json.dumps(data).encode(), ('127.0.0.1', 41234))
            last_data = now
    except KeyboardInterrupt:
        print('\nBoard-Bruecke beendet.')
    except (OSError, RuntimeError, ValueError) as error:
        sys.exit(str(error))
    finally:
        device.close()
        udp.close()


if __name__ == '__main__':
    main()
