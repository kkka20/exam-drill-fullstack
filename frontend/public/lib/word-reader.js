(function(root){
  'use strict';
  const compoundSignature=[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1];
  const maxFileSize=50*1024*1024;
  const maxCharacters=10000000;

  function stripFields(text){
    const fields=[];
    let output='';
    for(const character of text){
      if(character==='\x13') fields.push(false);
      else if(character==='\x14' && fields.length) fields[fields.length-1]=true;
      else if(character==='\x15') fields.pop();
      else if(fields.every(Boolean)) output+=character;
    }
    return output.replace(/\r\n?/g,'\n').replace(/[\x0b\x0c\x0e\x07]/g,'\n').replace(/\x1e/g,'-').replace(/[\x00-\x08\x0f-\x1f]/g,'');
  }

  function legacyText(bytes){
    if(!root.CFB) throw new Error('Word 解析组件缺失，请使用完整程序文件夹或单文件版');
    let container;
    try{ container=root.CFB.read(bytes,{type:'array'}); }
    catch(error){ throw new Error('Word 文件结构损坏，无法读取，请用 Word 或 WPS 重新另存为 .docx'); }
    const stream=name=>{
      const entry=root.CFB.find(container,name);
      return entry?.content ? Uint8Array.from(entry.content) : null;
    };
    const document=stream('WordDocument');
    if(!document){
      if(stream('EncryptedPackage')) throw new Error('此 Word 文档已加密，请去除打开密码后重新导入');
      throw new Error('文件内没有 Word 正文，请确认选择了正确的 Word 文档');
    }
    const view=new DataView(document.buffer,document.byteOffset,document.byteLength);
    const invalid=()=>new Error('Word 正文结构不完整，请用 Word 或 WPS 重新另存为 .docx');
    const uint16=offset=>{
      if(offset<0 || offset+2>view.byteLength) throw invalid();
      return view.getUint16(offset,true);
    };
    const uint32=offset=>{
      if(offset<0 || offset+4>view.byteLength) throw invalid();
      return view.getUint32(offset,true);
    };
    if(uint16(0)!==0xa5ec || uint16(2)<0x00c1) throw new Error('此版本的旧 Word 格式暂不支持，请用 Word 或 WPS 另存为 .docx');
    const flags=uint16(10);
    if(flags & 0x8100) throw new Error('此 Word 文档已加密，请去除打开密码后重新导入');
    const table=stream(flags & 0x0200 ? '1Table' : '0Table');
    if(!table) throw invalid();
    const longWords=34+uint16(32)*2;
    if(uint16(longWords)<4) throw invalid();
    const characters=uint32(longWords+2+3*4);
    if(characters>maxCharacters) throw new Error('Word 正文过长，请分章节另存后导入');
    const offsets=longWords+2+uint16(longWords)*4;
    if(uint16(offsets)<=33) throw invalid();
    const clxStart=uint32(offsets+2+33*8);
    const clxSize=uint32(offsets+2+33*8+4);
    const clxEnd=clxStart+clxSize;
    if(!clxSize || clxEnd>table.length) throw invalid();
    const tableView=new DataView(table.buffer,table.byteOffset,table.byteLength);
    let cursor=clxStart;
    while(cursor<clxEnd && table[cursor]===1){
      if(cursor+3>clxEnd) throw invalid();
      cursor+=3+tableView.getUint16(cursor+1,true);
    }
    if(cursor+5>clxEnd || table[cursor]!==2) throw invalid();
    const pieceSize=tableView.getUint32(cursor+1,true);
    const pieceStart=cursor+5;
    if(pieceSize<4 || (pieceSize-4)%12 || pieceStart+pieceSize>clxEnd) throw invalid();
    const pieceCount=(pieceSize-4)/12;
    const descriptors=pieceStart+(pieceCount+1)*4;
    const parts=[];
    for(let index=0;index<pieceCount;index++){
      const first=tableView.getUint32(pieceStart+index*4,true);
      const last=tableView.getUint32(pieceStart+(index+1)*4,true);
      if(last<first) throw invalid();
      if(first>=characters) break;
      const length=Math.min(last,characters)-first;
      const encodedOffset=tableView.getUint32(descriptors+index*8+2,true);
      const compressed=!!(encodedOffset & 0x40000000);
      const fileOffset=(encodedOffset & 0x3fffffff)/(compressed ? 2 : 1);
      const byteLength=length*(compressed ? 1 : 2);
      if(!Number.isInteger(fileOffset) || fileOffset+byteLength>document.length) throw invalid();
      parts.push(new TextDecoder(compressed ? 'windows-1252' : 'utf-16le').decode(document.subarray(fileOffset,fileOffset+byteLength)));
    }
    if(characters && !parts.length) throw invalid();
    return stripFields(parts.join(''));
  }

  async function extract(file){
    if(file.size>maxFileSize) throw new Error('Word 文件超过 50 MB，请拆分后再导入');
    const buffer=await file.arrayBuffer();
    const bytes=new Uint8Array(buffer);
    if(compoundSignature.every((value,index)=>bytes[index]===value)) return legacyText(bytes);
    if(bytes[0]===0x50 && bytes[1]===0x4b){
      if(!root.mammoth) throw new Error('Word 解析组件缺失，请使用完整程序文件夹或单文件版');
      try{
        const result=await root.mammoth.extractRawText({arrayBuffer:buffer});
        if(result.value.length>maxCharacters) throw new Error('正文过长，请分章节导入');
        return result.value;
      }catch(error){ throw new Error('DOCX 读取失败：'+error.message+'；请用 Word 或 WPS 打开检查后重新保存'); }
    }
    const prefix=new TextDecoder().decode(bytes.subarray(0,512)).replace(/^\uFEFF/,'').trimStart();
    if(/^\{\\rtf/i.test(prefix)) throw new Error('这是 RTF 格式文档，请用 Word 或 WPS 另存为 .docx，不能只修改扩展名');
    if(/^(?:<!doctype\s+html|<html|<\?xml)/i.test(prefix)) throw new Error('这是网页或 XML 格式的 Word 文档，请用 Word 或 WPS 另存为 .docx');
    throw new Error('无法识别此 Word 文件，请用 Word 或 WPS 另存为 .docx，不能只修改扩展名');
  }

  const api={extract,legacyText};
  root.WordReader=api;
  if(typeof module!=='undefined' && module.exports) module.exports=api;
})(typeof globalThis!=='undefined' ? globalThis : window);
