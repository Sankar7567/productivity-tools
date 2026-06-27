import sys
import json
import os
from pypdf import PdfWriter, PdfReader

def print_progress(status, percent):
    print(f"PROGRESS:{status}:{percent}")
    sys.stdout.flush()

def print_log(message):
    print(f"LOG:{message}")
    sys.stdout.flush()

def print_warn(message):
    print(f"WARNING:{message}")
    sys.stdout.flush()

def print_error(message):
    print(f"ERROR:{message}")
    sys.stdout.flush()

def main():
    print_progress("Preparing...", 5)
    
    # Read input JSON from stdin
    try:
        input_data = json.loads(sys.stdin.read())
        files = input_data.get('files', [])
        output_file = input_data.get('outputFile', '')
    except Exception as e:
        print_error(f"Failed to parse execution input: {str(e)}")
        sys.exit(1)

    if not files or len(files) < 2:
        print_error("At least two PDF files are required to merge.")
        sys.exit(1)

    if not output_file:
        print_error("Output file path is not specified.")
        sys.exit(1)

    merger = PdfWriter()
    total_files = len(files)
    
    # Track page count sum for verification
    expected_page_count = 0

    try:
        # Loop and read input PDFs
        for index, file_path in enumerate(files):
            step = index + 1
            percent = 10 + int((index / total_files) * 60) # Map 0..N files to 10..70% progress
            
            basename = os.path.basename(file_path)
            print_progress(f"Reading PDF {step} of {total_files} ({basename})...", percent)
            print_log(f"Reading input file: {file_path}")

            if not os.path.exists(file_path):
                print_error(f"Input file does not exist: {file_path}")
                sys.exit(1)

            # Check if file is encrypted or corrupt
            try:
                reader = PdfReader(file_path)
                if reader.is_encrypted:
                    print_error(f"File is encrypted or password-protected: {basename}")
                    sys.exit(1)
                
                # Retrieve page count
                expected_page_count += len(reader.pages)
            except Exception as e:
                print_error(f"Corrupted or invalid PDF: {basename}. Details: {str(e)}")
                sys.exit(1)

            # Append PDF
            merger.append(file_path)
            print_log(f"Appended pages of {basename} successfully.")

        # Ensure output folder exists
        output_dir = os.path.dirname(output_file)
        if output_dir and not os.path.exists(output_dir):
            os.makedirs(output_dir, exist_ok=True)

        print_progress("Writing Output...", 80)
        print_log(f"Writing merged PDF to: {output_file}")
        
        # Write merged file
        with open(output_file, "wb") as f_out:
            merger.write(f_out)
        
        print_progress("Verifying Output...", 90)
        print_log("Performing post-merge verification checks...")
        
        # Verify output file exists and has size
        if not os.path.exists(output_file):
            print_error("Output file was not generated.")
            sys.exit(1)
            
        file_size = os.path.getsize(output_file)
        if file_size == 0:
            print_error("Generated output file is empty (0 bytes).")
            sys.exit(1)

        # Verify page count matches
        try:
            out_reader = PdfReader(output_file)
            actual_pages = len(out_reader.pages)
            print_log(f"Verification: Sum of input pages = {expected_page_count}, Merged PDF pages = {actual_pages}")
            
            if actual_pages != expected_page_count:
                print_error(f"Verification mismatch: expected {expected_page_count} pages, got {actual_pages} pages.")
                sys.exit(1)
        except Exception as e:
            print_error(f"Output verification failed: Merged file is unreadable. Details: {str(e)}")
            sys.exit(1)

        # Print output JSON marker for JS wrapper
        output_result = {
            "filePath": output_file,
            "pageCount": expected_page_count,
            "fileSize": file_size
        }
        
        print_progress("Completed.", 100)
        print(f"[OUTPUT_DATA] {json.dumps(output_result)}")
        sys.stdout.flush()
        sys.exit(0)

    except Exception as e:
        print_error(f"Unexpected exception during merge: {str(e)}")
        sys.exit(1)
    finally:
        merger.close()

if __name__ == "__main__":
    main()
