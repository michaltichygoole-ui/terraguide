"""Count layer records without decoding every feature's geometry or tags."""
from collections import Counter

def varint(data, i):
    value = 0
    for shift in range(0, 70, 7):
        if i >= len(data):
            raise ValueError('Truncated MVT variable-length integer')
        b = data[i]
        value |= (b & 127) << shift
        i += 1
        if b < 128:
            return value, i
    raise ValueError('MVT variable-length integer overflow')

def fields(data):
    i = 0
    while i < len(data):
        tag, i = varint(data, i)
        if tag >> 3 == 0:
            raise ValueError('MVT field 0')
        wire = tag & 7
        if wire == 0:
            value, i = varint(data, i)
        elif wire in (1, 2, 5):
            if wire == 2:
                n, i = varint(data, i)
            else:
                n = 8 if wire == 1 else 4
            if i + n > len(data):
                raise ValueError('Truncated MVT field')
            value = data[i:i+n]
            i += n
        else:
            raise ValueError('Unsupported MVT wire type')
        yield tag >> 3, value

def counts(data):
    layers = Counter()
    for field, layer in fields(memoryview(data)):
        if field != 3:
            continue
        name, version, records = '', 0, 0
        for key, value in fields(layer):
            if key == 1:
                name = bytes(value).decode('utf8')
            elif key == 15:
                version = value
            elif key == 2:
                records += 1
        if not name or version not in (1, 2):
            raise ValueError('Missing MVT layer metadata')
        layers[name] += records
    if not sum(layers.values()):
        raise ValueError('Empty vector tile')
    return layers
