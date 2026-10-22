"""Generate project-owned, offline triangle assets. No downloaded model licenses."""
import base64
import io
import json
from pathlib import Path
import struct
import zipfile

root = Path(__file__).parent / 'models'
root.mkdir(exist_ok=True)
positions = struct.pack('<9f', 0, 0, 0, 1, 0, 0, 0, 1, 0)
gltf = {
    'asset': {'version': '2.0', 'generator': 'Cerebro3D offline release fixtures'},
    'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0, 'name': 'Triangle'}],
    'meshes': [{'primitives': [{'attributes': {'POSITION': 0}}]}],
    'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': 3, 'type': 'VEC3', 'min': [0, 0, 0], 'max': [1, 1, 0]}],
    'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(positions)}],
    'buffers': [{'byteLength': len(positions)}],
}
glb_json = json.dumps(gltf, separators=(',', ':')).encode()
glb_json += b' ' * (-len(glb_json) % 4)
glb = struct.pack('<III', 0x46546c67, 2, 12 + 8 + len(glb_json) + 8 + len(positions))
glb += struct.pack('<II', len(glb_json), 0x4e4f534a) + glb_json
glb += struct.pack('<II', len(positions), 0x004e4942) + positions
(root / 'triangle.glb').write_bytes(glb)
gltf['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(positions).decode()
(root / 'triangle.gltf').write_text(json.dumps(gltf), encoding='utf-8')
animated = json.loads(json.dumps(gltf))
animated['nodes'] = [{'children': [1]}, {'mesh': 0, 'name': 'MovingMesh'}]
animated_bytes = positions + struct.pack('<2f', 0, 1) + struct.pack('<6f', 0, 0, 0, 1, 0, 0)
animated['buffers'] = [{'byteLength': len(animated_bytes), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(animated_bytes).decode()}]
animated['bufferViews'] += [{'buffer': 0, 'byteOffset': 36, 'byteLength': 8}, {'buffer': 0, 'byteOffset': 44, 'byteLength': 24}]
animated['accessors'] += [{'bufferView': 1, 'componentType': 5126, 'count': 2, 'type': 'SCALAR', 'min': [0], 'max': [1]}, {'bufferView': 2, 'componentType': 5126, 'count': 2, 'type': 'VEC3'}]
animated['animations'] = [{'name': 'MoveUnnamedGroup', 'samplers': [{'input': 1, 'output': 2, 'interpolation': 'LINEAR'}], 'channels': [{'sampler': 0, 'target': {'node': 0, 'path': 'translation'}}]}]
(root / 'animated-unnamed.gltf').write_text(json.dumps(animated), encoding='utf-8')
(root / 'triangle.obj').write_text('o Triangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n')
(root / 'triangle.stl').write_text('solid Triangle\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid Triangle\n')
(root / 'triangle.ply').write_text('ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n')
(root / 'triangle.vtk').write_text('# vtk DataFile Version 3.0\nTriangle\nASCII\nDATASET POLYDATA\nPOINTS 3 float\n0 0 0\n1 0 0\n0 1 0\nPOLYGONS 1 4\n3 0 1 2\n' + '\n' * 256)
(root / 'triangle.dae').write_text('''<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><created>2026-10-22T00:00:00Z</created><modified>2026-10-22T00:00:00Z</modified><unit meter="1" name="meter"/><up_axis>Y_UP</up_axis></asset>
<library_geometries><geometry id="triangle"><mesh><source id="positions"><float_array id="positions-array" count="9">0 0 0 1 0 0 0 1 0</float_array><technique_common><accessor source="#positions-array" count="3" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source><vertices id="vertices"><input semantic="POSITION" source="#positions"/></vertices><triangles count="1"><input semantic="VERTEX" source="#vertices" offset="0"/><p>0 1 2</p></triangles></mesh></geometry></library_geometries>
<library_visual_scenes><visual_scene id="Scene"><node id="Triangle"><instance_geometry url="#triangle"/></node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#Scene"/></scene></COLLADA>''', encoding='utf-8')
(root / 'triangle.fbx').write_text('; ' + '_' * 256 + '\n' + '''; FBX 7.4.0 project file
FBXHeaderExtension:  {
\tFBXHeaderVersion: 1003
\tFBXVersion: 7400
}
Objects:  {
\tGeometry: 1, "Geometry::Triangle", "Mesh" {
\t\tVertices: *9 {
\t\t\ta: 0,0,0,1,0,0,0,1,0
\t\t}
\t\tPolygonVertexIndex: *3 {
\t\t\ta: 0,1,-3
\t\t}
\t}
\tModel: 2, "Model::Triangle", "Mesh" {
\t\tVersion: 232
\t\tProperties70:  {
\t\t\tP: "Lcl Translation", "Lcl Translation", "", "A",0,0,0
\t\t\tP: "Lcl Rotation", "Lcl Rotation", "", "A",0,0,0
\t\t\tP: "Lcl Scaling", "Lcl Scaling", "", "A",1,1,1
\t\t}
\t\tShading: T
\t\tCulling: "CullingOff"
\t}
}
Connections:  {
\tC: "OO",1,2
\tC: "OO",2,0
}
''', encoding='utf-8')
model = '''<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1"/></build></model>'''
rels = '''<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'''
content_types = '''<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'''
for compression, name in [(zipfile.ZIP_DEFLATED, 'triangle.3mf'), (zipfile.ZIP_STORED, 'triangle-stored.3mf')]:
    with zipfile.ZipFile(root / name, 'w', compression=compression) as archive:
        for path, text in [('[Content_Types].xml', content_types), ('_rels/.rels', rels), ('3D/3dmodel.model', model)]:
            info = zipfile.ZipInfo(path, date_time=(2026, 10, 22, 0, 0, 0))
            info.compress_type = compression
            archive.writestr(info, text)

# The pinned upstream ETC1S sample is vendored with its MIT license. The glTF
# geometry and UVs are ours; the asset is self-contained for File/blob loading.
ktx = root / 'sample-etc1s.ktx2'
if ktx.exists():
    textured = json.loads(json.dumps(gltf))
    raw = positions + struct.pack('<6f', 0, 0, 1, 0, 0, 1)
    textured['buffers'] = [{'byteLength': len(raw), 'uri': 'data:application/octet-stream;base64,' + base64.b64encode(raw).decode()}]
    textured['bufferViews'].append({'buffer': 0, 'byteOffset': 36, 'byteLength': 24})
    textured['accessors'].append({'bufferView': 1, 'componentType': 5126, 'count': 3, 'type': 'VEC2'})
    primitive = textured['meshes'][0]['primitives'][0]
    primitive['attributes']['TEXCOORD_0'] = 1
    primitive['material'] = 0
    textured['extensionsUsed'] = ['KHR_texture_basisu']
    textured['extensionsRequired'] = ['KHR_texture_basisu']
    textured['images'] = [{'uri': 'data:image/ktx2;base64,' + base64.b64encode(ktx.read_bytes()).decode()}]
    textured['textures'] = [{'extensions': {'KHR_texture_basisu': {'source': 0}}}]
    textured['materials'] = [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}}]
    (root / 'triangle-ktx2.gltf').write_text(json.dumps(textured), encoding='utf-8')
